import { NextRequest, NextResponse } from "next/server";
import { freshnessTtl, isUnexpired, liveTimestamps } from "@/lib/dataFreshness";
import { cacheService } from "@/services/cache.service";
import {
  areValidCoordinates,
  haversineDistanceKm,
  resolveDestinationIdentity,
} from "@/lib/destinationResolver";
import { extractCleanDestinationName, toDestinationSlug } from "@/lib/destinationRegistry";

/**
 * Dynamic Weather & Travel Intelligence API
 * Always resolves verified coordinates first (never queries ambiguous city names alone).
 * Uses OpenWeather + WeatherAPI.com and returns honest unavailable state if both fail.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawDest = searchParams.get("destination")?.trim();
  const latStr = searchParams.get("lat");
  const lngStr = searchParams.get("lng");

  if (!rawDest && (!latStr || !lngStr)) {
    return NextResponse.json(
      { success: false, available: false, error: "Destination or coordinates are required." },
      { status: 400 }
    );
  }

  try {
    const cleanName = rawDest ? extractCleanDestinationName(rawDest) || rawDest : "";
    const resolved = cleanName ? await resolveDestinationIdentity(cleanName) : null;

    const passedCoords =
      latStr && lngStr ? { lat: parseFloat(latStr), lng: parseFloat(lngStr) } : null;

    // Prefer verified destination identity coordinates unless passed coordinates match closely
    let coords = resolved?.coordinates || null;
    if (areValidCoordinates(passedCoords)) {
      if (!coords || haversineDistanceKm(coords, passedCoords) <= 120) {
        coords = passedCoords;
      }
    }

    if (!resolved && !coords) {
      return NextResponse.json(
        { success: false, available: false, error: "Destination could not be resolved." },
        { status: 404 }
      );
    }

    const displayName = resolved?.name || cleanName || "Destination";
    const slug = resolved?.slug || (cleanName ? toDestinationSlug(cleanName) : `${coords!.lat.toFixed(2)}_${coords!.lng.toFixed(2)}`);
    const cacheKey = `v3:weather:card:${slug}:${coords?.lat.toFixed(3)}:${coords?.lng.toFixed(3)}`;

    const cachedData = await cacheService.get<any>(cacheKey);
    if (cachedData && isUnexpired(cachedData.expiresAt)) {
      return NextResponse.json({ success: true, available: true, data: { ...cachedData, freshness: "cached" }, cached: true });
    }

    const owKey = process.env.OPENWEATHER_API_KEY || process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY;
    const waKey = process.env.WEATHER_API_KEY;

    let current: any = null;
    let timing: ReturnType<typeof liveTimestamps> = null;
    let dailyForecast: any[] = [];
    let source = "unavailable";

    // 1. Primary: OpenWeather by verified lat/lon
    if (owKey && coords) {
      try {
        const [currRes, foreRes] = await Promise.all([
          fetch(
            `https://api.openweathermap.org/data/2.5/weather?lat=${coords.lat}&lon=${coords.lng}&units=metric&appid=${owKey}`,
            { signal: AbortSignal.timeout(5500) }
          ),
          fetch(
            `https://api.openweathermap.org/data/2.5/forecast?lat=${coords.lat}&lon=${coords.lng}&units=metric&appid=${owKey}`,
            { signal: AbortSignal.timeout(5500) }
          ),
        ]);

        if (currRes.ok) {
          const w = await currRes.json();
          timing = liveTimestamps(w.dt, freshnessTtl.weatherSeconds);
          if (!timing || !Number.isFinite(w.main?.temp)) throw new Error("Weather observation unavailable");
          source = "openweather";
          current = {
            temp: Math.round(Number(w.main?.temp ?? 0)),
            feelsLike: Math.round(Number(w.main?.feels_like ?? w.main?.temp ?? 0)),
            condition: w.weather?.[0]?.main || "Clear",
            description: w.weather?.[0]?.description || "",
            icon: w.weather?.[0]?.icon || "01d",
            humidity: w.main?.humidity ?? null,
            wind: w.wind?.speed != null ? Math.round(w.wind.speed * 3.6) : null,
            visibility: w.visibility != null ? (w.visibility / 1000).toFixed(1) : null,
            uvIndex: null as number | null,
            sunrise: w.sys?.sunrise
              ? new Date(w.sys.sunrise * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
              : null,
            sunset: w.sys?.sunset
              ? new Date(w.sys.sunset * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
              : null,
          };
        }

        if (foreRes.ok) {
          const f = await foreRes.json();
          if (Array.isArray(f?.list) && f.list.length > 0) {
            // Group 3-hour blocks by YYYY-MM-DD for accurate daily min/max
            const dayMap = new Map<string, any[]>();
            for (const item of f.list) {
              const dateKey = String(item.dt_txt || "").slice(0, 10) || new Date(item.dt * 1000).toISOString().slice(0, 10);
              if (!dayMap.has(dateKey)) dayMap.set(dateKey, []);
              dayMap.get(dateKey)!.push(item);
            }
            dailyForecast = Array.from(dayMap.entries())
              .slice(0, 7)
              .map(([dateKey, items]) => {
                const temps = items.map((x) => Number(x.main?.temp)).filter(Number.isFinite);
                const pops = items.map((x) => Math.round((Number(x.pop) || 0) * 100));
                const rep = items[Math.floor(items.length / 2)] || items[0];
                const dObj = new Date(dateKey + "T12:00:00Z");
                return {
                  day: dObj.toLocaleDateString("en-US", { weekday: "short" }),
                  date: dObj.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
                  tempMin: temps.length ? Math.round(Math.min(...temps)) : current?.temp ?? 0,
                  tempMax: temps.length ? Math.round(Math.max(...temps)) : current?.temp ?? 0,
                  condition: rep?.weather?.[0]?.main || "Clear",
                  icon: rep?.weather?.[0]?.icon || "01d",
                  pop: pops.length ? Math.max(...pops) : 0,
                };
              });
          }
        }
      } catch (err) {
        console.warn("[Weather API] OpenWeather fetch failed:", err);
      }
    }

    // 2. Secondary / Supplement: WeatherAPI.com (fills UV index + multi-day if OpenWeather failed)
    if (waKey && coords && (!current || dailyForecast.length === 0 || current.uvIndex === null)) {
      try {
        const waRes = await fetch(
          `https://api.weatherapi.com/v1/forecast.json?key=${waKey}&q=${coords.lat},${coords.lng}&days=7&aqi=no`,
          { signal: AbortSignal.timeout(5500) }
        );
        if (waRes.ok) {
          const wa = await waRes.json();
          const c = wa?.current;
          const fDays = wa?.forecast?.forecastday || [];

          const secondaryTiming = liveTimestamps(c?.last_updated_epoch, freshnessTtl.weatherSeconds);
          if (!current && secondaryTiming && Number.isFinite(c?.temp_c)) {
            timing = secondaryTiming;
            source = "weatherapi";
            current = {
              temp: Math.round(Number(c.temp_c)),
              feelsLike: Math.round(Number(c.feelslike_c ?? c.temp_c)),
              condition: c.condition?.text || "Clear",
              description: c.condition?.text || "",
              icon: c.condition?.icon || "",
              humidity: c.humidity ?? null,
              wind: c.wind_kph != null ? Math.round(c.wind_kph) : null,
              visibility: c.vis_km != null ? String(c.vis_km) : null,
              uvIndex: c.uv ?? null,
              sunrise: fDays[0]?.astro?.sunrise || null,
              sunset: fDays[0]?.astro?.sunset || null,
            };
          } else if (current && c?.uv != null) {
            current.uvIndex = c.uv;
          }

          if (dailyForecast.length === 0 && fDays.length > 0) {
            dailyForecast = fDays.map((d: any) => {
              const dObj = new Date(d.date + "T12:00:00Z");
              return {
                day: dObj.toLocaleDateString("en-US", { weekday: "short" }),
                date: dObj.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
                tempMin: Math.round(Number(d.day?.mintemp_c ?? 0)),
                tempMax: Math.round(Number(d.day?.maxtemp_c ?? 0)),
                condition: d.day?.condition?.text || "Clear",
                icon: d.day?.condition?.icon || "",
                pop: Number(d.day?.daily_chance_of_rain ?? 0),
              };
            });
          }
        }
      } catch (err) {
        console.warn("[Weather API] WeatherAPI fetch failed:", err);
      }
    }

    // Do NOT invent fake temperatures or fake dates if live providers failed!
    if (!current || !timing) {
      return NextResponse.json({
        success: true,
        available: false,
        freshness: "unavailable",
        data: null,
        message: `Live weather data is currently unavailable for ${displayName}.`,
      });
    }

    const warnings: Array<{ type: string; severity: "Low" | "Medium" | "High"; message: string }> = [];
    const packingSuggestions: string[] = [];

    if (resolved?.seasonalAdvisory) {
      warnings.push({
        type: "Seasonal Advisory",
        severity: "High",
        message: resolved.seasonalAdvisory,
      });
    }

    const condLower = String(current.condition || "").toLowerCase();
    if (condLower.includes("rain") || condLower.includes("storm") || dailyForecast.some((d) => d.pop >= 50)) {
      warnings.push({
        type: "Rain",
        severity: "Medium",
        message: "Precipitation expected in the forecast. Plan outdoor excursions earlier in the day.",
      });
      packingSuggestions.push("Waterproof jacket or poncho", "Quick-dry footwear");
    }

    if (current.temp <= 8 || (resolved?.altitudeMeters && resolved.altitudeMeters > 2500)) {
      warnings.push({
        type: "Cold & Altitude",
        severity: current.temp <= 2 ? "High" : "Medium",
        message: `Chilly conditions (${current.temp}°C${resolved?.altitudeMeters ? ` at ~${resolved.altitudeMeters}m` : ""}). Layer properly for early mornings and nights.`,
      });
      packingSuggestions.push("Thermal base layers", "Heavy insulated jacket", "Warm gloves & beanie");
    } else if (current.temp >= 33) {
      warnings.push({
        type: "Heat",
        severity: "Medium",
        message: `Warm temperatures (${current.temp}°C). Hydrate frequently and avoid peak midday sun.`,
      });
      packingSuggestions.push("Breathable cotton clothing", "Sunscreen SPF 50+", "Refillable water bottle");
    } else {
      packingSuggestions.push("Comfortable walking shoes", "Daypack & layered pullover", "Sunscreen & sunglasses");
    }

    const responsePayload = {
      destination: displayName,
      coordinates: coords,
      source,
      current,
      forecast: dailyForecast,
      intelligence: {
        insight: `Observed conditions in ${displayName}: ${current.temp}°C (${current.condition}).${resolved?.bestSeason ? ` Best visiting season: ${resolved.bestSeason}.` : ""}`,
        warnings,
        packingSuggestions,
      },
      ...timing,
      updatedAt: timing.fetchedAt,
      freshness: "live",
    };

    await cacheService.set(cacheKey, responsePayload, freshnessTtl.weatherSeconds).catch(() => {});
    return NextResponse.json({ success: true, available: true, data: responsePayload, cached: false });
  } catch (error: any) {
    console.error("[Weather API] Error:", error);
    return NextResponse.json(
      { success: false, available: false, error: error.message || "Failed to fetch live weather data" },
      { status: 500 }
    );
  }
}
