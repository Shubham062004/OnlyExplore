import { WeatherService, WeatherForecast } from "@/services/weather.service";

export type { WeatherForecast };

export async function getWeatherForDestination(
  destination: string,
  coordinates?: { lat: number; lng: number }
): Promise<WeatherForecast | null> {
  return WeatherService.getWeatherForDestination(destination, coordinates);
}
