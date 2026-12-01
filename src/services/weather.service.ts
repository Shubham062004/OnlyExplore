import { cacheService } from "./cache.service";
import {
  areValidCoordinates,
  resolveDestinationIdentity,
} from "@/lib/destinationResolver";
import { extractCleanDestinationName, toDestinationSlug } from "@/lib/destinationRegistry";

export interface WeatherForecast {
  temperature: number;
  humidity: number;
  windSpeed: number;
  rainProbability: number;
  condition?: string;
  forecast7Days: Array<{
    day: string;
    date: string;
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
    const cacheKey = `v2:weather:summary:${slug}`;

    const cached = await cacheService.get<WeatherForecast>(cacheKey);
    if (cached) {
      return cached;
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
          const forecast: WeatherForecast = {
            temperature: Math.round(Number(data.main?.temp ?? 20)),
            humidity: Math.round(Number(data.main?.humidity ?? 55)),
            windSpeed: Math.round(Number(data.wind?.speed ?? 0) * 3.6),
            rainProbability: Number(data.clouds?.all ?? 0),
            condition: data.weather?.[0]?.main || "Clear",
            forecast7Days: [],
            source: "openweather",
          };
          await cacheService.set(cacheKey, forecast, 15 * 60).catch(() => {});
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
            day: new Date(d.date).toLocaleDateString("en-US", { weekday: "short" }),
            date: new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            tempMin: Math.round(Number(d.day?.mintemp_c ?? 0)),
            tempMax: Math.round(Number(d.day?.maxtemp_c ?? 0)),
            condition: d.day?.condition?.text || "Clear",
            icon: d.day?.condition?.icon || "",
            pop: Number(d.day?.daily_chance_of_rain ?? 0),
          }));

          if (curr) {
            const forecast: WeatherForecast = {
              temperature: Math.round(Number(curr.temp_c ?? 20)),
              humidity: Math.round(Number(curr.humidity ?? 55)),
              windSpeed: Math.round(Number(curr.wind_kph ?? 0)),
              rainProbability: Number(days[0]?.pop ?? curr.cloud ?? 0),
              condition: curr.condition?.text || "Clear",
              forecast7Days: days,
              source: "weatherapi",
            };
            await cacheService.set(cacheKey, forecast, 15 * 60).catch(() => {});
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
