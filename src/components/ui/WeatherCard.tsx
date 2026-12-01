"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Sun,
  CloudRain,
  Wind,
  Droplets,
  Eye,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface WeatherCardProps {
  destination: string;
  lat?: number;
  lng?: number;
}

export function WeatherCard({ destination, lat, lng }: WeatherCardProps) {
  const [weatherData, setWeatherData] = useState<any | null>(null);
  const [available, setAvailable] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);

  const fetchWeather = useCallback(async () => {
    setLoading(true);
    try {
      const hasCoords =
        typeof lat === "number" &&
        typeof lng === "number" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        (lat !== 0 || lng !== 0);
      const url = `/api/weather?destination=${encodeURIComponent(destination)}${
        hasCoords ? `&lat=${lat}&lng=${lng}` : ""
      }`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.available !== false && json.data) {
          setWeatherData(json.data);
          setAvailable(true);
        } else {
          setWeatherData(null);
          setAvailable(false);
        }
      } else {
        setWeatherData(null);
        setAvailable(false);
      }
    } catch (err) {
      console.warn("Weather fetch failed:", err);
      setWeatherData(null);
      setAvailable(false);
    } finally {
      setLoading(false);
    }
  }, [destination, lat, lng]);

  useEffect(() => {
    fetchWeather();
  }, [fetchWeather]);

  if (loading) {
    return (
      <div className="w-full h-64 bg-card border border-border/50 rounded-[2.5rem] p-8 animate-pulse space-y-6">
        <div className="h-6 w-48 bg-muted rounded-full" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="h-20 bg-muted rounded-2xl" />
          <div className="h-20 bg-muted rounded-2xl" />
          <div className="h-20 bg-muted rounded-2xl" />
          <div className="h-20 bg-muted rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!available || !weatherData) {
    return (
      <div className="w-full bg-card border border-border/60 rounded-[2.5rem] p-8 my-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-muted text-muted-foreground rounded-full text-[10px] font-black uppercase tracking-widest">
            <CloudRain className="w-3.5 h-3.5" /> Weather Telemetry Unavailable
          </div>
          <h3 className="text-xl font-bold font-headline">
            Live weather for {destination} could not be loaded right now
          </h3>
          <p className="text-xs text-muted-foreground">
            We only display verified station observations rather than synthetic temperature guesses.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchWeather}
          className="rounded-full gap-2 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </Button>
      </div>
    );
  }

  const { current, forecast, intelligence } = weatherData;

  return (
    <div className="w-full bg-card border border-border/60 rounded-[2.5rem] p-8 shadow-2xl shadow-black/5 space-y-8 my-8">
      {/* Current Header & Weather Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-border/50 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 text-amber-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-amber-500/20">
            <Sun className="w-3.5 h-3.5" /> Live Weather Conditions
          </div>
          <h3 className="text-3xl md:text-4xl font-black font-headline uppercase tracking-tight">
            {destination} <span className="text-primary">{current.temp}°C</span>
          </h3>
          <p className="text-xs text-muted-foreground font-medium">
            {current.condition} — Feels like {current.feelsLike}°C
          </p>
        </div>

        {/* Current Weather Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-muted/40 rounded-2xl border border-border/30 text-center">
            <span className="text-[9px] font-black text-muted-foreground uppercase block">
              Humidity
            </span>
            <span className="text-sm font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
              <Droplets className="w-3.5 h-3.5 text-blue-500" />{" "}
              {current.humidity != null ? `${current.humidity}%` : "N/A"}
            </span>
          </div>
          <div className="p-3 bg-muted/40 rounded-2xl border border-border/30 text-center">
            <span className="text-[9px] font-black text-muted-foreground uppercase block">
              Wind
            </span>
            <span className="text-sm font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
              <Wind className="w-3.5 h-3.5 text-teal-500" />{" "}
              {current.wind != null ? `${current.wind} km/h` : "N/A"}
            </span>
          </div>
          <div className="p-3 bg-muted/40 rounded-2xl border border-border/30 text-center">
            <span className="text-[9px] font-black text-muted-foreground uppercase block">
              Visibility
            </span>
            <span className="text-sm font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
              <Eye className="w-3.5 h-3.5 text-purple-500" />{" "}
              {current.visibility != null ? `${current.visibility} km` : "N/A"}
            </span>
          </div>
          <div className="p-3 bg-muted/40 rounded-2xl border border-border/30 text-center">
            <span className="text-[9px] font-black text-muted-foreground uppercase block">
              UV Index
            </span>
            <span className="text-sm font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
              <Sun className="w-3.5 h-3.5 text-amber-500" />{" "}
              {current.uvIndex != null ? current.uvIndex : "N/A"}
            </span>
          </div>
        </div>
      </div>

      {/* Weather Intelligence & Advisories */}
      {intelligence && (
        <div className="space-y-4 bg-primary/5 border border-primary/20 p-6 rounded-3xl">
          <div className="flex items-center gap-2 text-primary font-black uppercase text-xs tracking-wider">
            <Sparkles className="w-4 h-4" /> Weather & Season Guidance
          </div>
          <p className="text-xs text-foreground font-medium leading-relaxed">
            {intelligence.insight}
          </p>

          {intelligence.warnings && intelligence.warnings.length > 0 && (
            <div className="space-y-2 pt-2">
              {intelligence.warnings.map((w: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs font-bold text-amber-700 bg-amber-500/10 p-3 rounded-2xl border border-amber-500/20"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>{w.message}</span>
                </div>
              ))}
            </div>
          )}

          {intelligence.packingSuggestions && intelligence.packingSuggestions.length > 0 && (
            <div className="pt-2">
              <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                Weather Packing Recommendations
              </div>
              <div className="flex flex-wrap gap-2">
                {intelligence.packingSuggestions.map((item: string, i: number) => (
                  <span
                    key={i}
                    className="px-3 py-1 bg-background border border-border/50 rounded-full text-[9px] font-bold text-foreground flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" /> {item}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Multi-Day Forecast Grid */}
      {Array.isArray(forecast) && forecast.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-primary" /> {forecast.length}-Day Weather Forecast
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {forecast.map((day: any, idx: number) => (
              <div
                key={idx}
                className={`p-4 rounded-2xl border flex flex-col items-center justify-between text-center space-y-2 transition-all ${
                  idx === 0
                    ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                    : "bg-muted/30 border-border/40 hover:bg-muted/60"
                }`}
              >
                <div className="text-[10px] font-black uppercase tracking-wider">
                  {day.day} <span className="opacity-70">{day.date}</span>
                </div>
                <div className="text-xl font-bold">{day.tempMax}°</div>
                <div className="text-[9px] font-medium opacity-80">{day.condition}</div>
                {day.pop > 20 && (
                  <span
                    className={`text-[8px] font-bold px-2 py-0.5 rounded-full ${
                      idx === 0 ? "bg-white/20 text-white" : "bg-blue-500/10 text-blue-600"
                    }`}
                  >
                    Rain {day.pop}%
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
