import { freshnessTtl, liveTimestamps, isUnexpired } from "@/lib/dataFreshness";
import { cacheService } from "./cache.service";
import {
  areValidCoordinates,
  resolveDestinationIdentity,
} from "@/lib/destinationResolver";
import { extractCleanDestinationName, toDestinationSlug } from "@/lib/destinationRegistry";

export interface WeatherForecast {
  freshness: "live" | "cached";
  fetchedAt: string;
  expiresAt: string;
  observedAt: string;
  temperature: number;
  humidity: number;
  windSpeed: number;
  rainProbability: number;
  condition?: string;
  forecast7Days: Array<{
    day: string;
    date: string;
    isoDate?: string;
    tempMin: number;
    tempMax: number;
    condition: string;
    icon: string;
    pop: number;
  }>;
  source?: "openweather" | "weatherapi";
}

export class WeatherService {
  static async getWeatherForDestination(
    destination: string,
    coordinates?: { lat: number; lng: number }
  ): Promise<WeatherForecast | null> {
    const cleanName = extractCleanDestinationName(destination) || destination;
    const resolved = await resolveDestinationIdentity(cleanName);
    const coords = areValidCoordinates(coordinates)
      ? coordinates
      : resolved?.coordinates;

    if (!coords) {
      return null;
    }

    const slug = resolved?.slug || toDestinationSlug(cleanName);
    const cacheKey = `v3:weather:summary:${slug}:${coords.lat.toFixed(3)}:${coords.lng.toFixed(3)}`;

    const cached = await cacheService.get<WeatherForecast>(cacheKey);
    if (cached && isUnexpired(cached.expiresAt)) {
      return { ...cached, freshness: "cached" };
    }

    // 1. Try OpenWeather by verified lat/lon ONLY (never ambiguously by city name alone!)
    const owKey = process.env.OPENWEATHER_API_KEY;
    if (owKey) {
      try {
        const res = await fetch(
          `https://api.openweathermap.org/data/2.5/weather?lat=${coords.lat}&lon=${coords.lng}&appid=${owKey}&units=metric`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (res.ok) {
          const data = await res.json();
          const timing = liveTimestamps(data.dt, freshnessTtl.weatherSeconds);
          if (!timing || !Number.isFinite(data.main?.temp)) throw new Error("Weather observation unavailable");
          const forecast: WeatherForecast = {
            ...timing, freshness: "live",
            temperature: Math.round(data.main.temp),
            humidity: Math.round(Number(data.main?.humidity ?? 55)),
            windSpeed: Math.round(Number(data.wind?.speed ?? 0) * 3.6),
            rainProbability: 0,
            condition: data.weather?.[0]?.main || "Clear",
            forecast7Days: [],
            source: "openweather",
          };
          await cacheService.set(cacheKey, forecast, freshnessTtl.weatherSeconds).catch(() => {});
          return forecast;
        }
      } catch {
        // Fallback to WeatherAPI
      }
    }

    // 2. Fallback to WeatherAPI.com by verified lat/lon
    const waKey = process.env.WEATHER_API_KEY;
    if (waKey) {
      try {
        const res = await fetch(
          `https://api.weatherapi.com/v1/forecast.json?key=${waKey}&q=${coords.lat},${coords.lng}&days=5&aqi=no`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (res.ok) {
          const data = await res.json();
          const curr = data?.current;
          const days = (data?.forecast?.forecastday || []).map((d: any) => ({
            isoDate: d.date,
            day: new Date(d.date).toLocaleDateString("en-US", { weekday: "short" }),
            date: new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            tempMin: Math.round(Number(d.day?.mintemp_c ?? 0)),
            tempMax: Math.round(Number(d.day?.maxtemp_c ?? 0)),
            condition: d.day?.condition?.text || "Clear",
            icon: d.day?.condition?.icon || "",
            pop: Number(d.day?.daily_chance_of_rain ?? 0),
          }));

          const timing = liveTimestamps(curr?.last_updated_epoch, freshnessTtl.weatherSeconds);
          if (timing && Number.isFinite(curr?.temp_c)) {
            const forecast: WeatherForecast = {
              ...timing, freshness: "live",
              temperature: Math.round(curr.temp_c),
              humidity: Math.round(Number(curr.humidity ?? 55)),
              windSpeed: Math.round(Number(curr.wind_kph ?? 0)),
              rainProbability: Number(days[0]?.pop ?? curr.cloud ?? 0),
              condition: curr.condition?.text || "Clear",
              forecast7Days: days,
              source: "weatherapi",
            };
            await cacheService.set(cacheKey, forecast, freshnessTtl.weatherSeconds).catch(() => {});
            return forecast;
          }
        }
      } catch {
        // No weather source available
      }
    }

    return null;
  }
}

export default WeatherService;
