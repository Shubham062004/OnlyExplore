"use client";

import React, { useState, useEffect } from "react";
import {
  MapPin,
  ExternalLink,
  Copy,
  Check,
  Compass,
  Hotel,
  Utensils,
  ShieldAlert,
  HeartPulse,
  ShoppingBag,
  Car,
  CreditCard,
  Fuel,
  ArrowRight,
  Route,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface MapMarker {
  id: string;
  name: string;
  category:
    | "Attractions"
    | "Hotels"
    | "Food"
    | "Medical"
    | "Police"
    | "ATMs"
    | "Fuel"
    | "Shopping"
    | "Transport"
    | "Rentals"
    | "Emergency";
  subCategory?: string;
  rating?: number | null;
  distance?: string;
  openingHours?: string | null;
  image?: string | null;
  description?: string;
  coordinates: { lat: number; lng: number };
  verified?: boolean;
  source?: string;
}

export interface RoutePlan {
  waypoints: Array<{
    label: string;
    name: string;
    category: string;
    coordinates: { lat: number; lng: number };
  }>;
  metrics: {
    totalDistanceKm: number;
    drivingTimeMins: number;
    walkingTimeMins: number;
    formattedDriving: string;
    formattedWalking: string;
  };
}

interface InteractiveSmartMapProps {
  destination: string;
  initialMarkers?: MapMarker[];
  center?: { lat: number; lng: number } | null;
  onMarkerSelect?: (marker: MapMarker) => void;
}

const CATEGORIES = [
  { id: "All", label: "All Spots", icon: Compass },
  { id: "Attractions", label: "Attractions", icon: MapPin },
  { id: "Hotels", label: "Hotels & Stays", icon: Hotel },
  { id: "Food", label: "Food & Cafes", icon: Utensils },
  { id: "Medical", label: "Hospitals", icon: HeartPulse },
  { id: "Police", label: "Police", icon: ShieldAlert },
  { id: "ATMs", label: "ATMs & Banks", icon: CreditCard },
  { id: "Fuel", label: "Fuel Stations", icon: Fuel },
  { id: "Shopping", label: "Shopping", icon: ShoppingBag },
  { id: "Transport", label: "Transport", icon: Car },
];

function isValidCoordPair(c?: { lat?: number; lng?: number } | null): c is { lat: number; lng: number } {
  return (
    !!c &&
    typeof c.lat === "number" &&
    typeof c.lng === "number" &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    (c.lat !== 0 || c.lng !== 0)
  );
}

export function InteractiveSmartMap({
  destination,
  initialMarkers = [],
  center = null,
  onMarkerSelect,
}: InteractiveSmartMapProps) {
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);
  const [markers, setMarkers] = useState<MapMarker[]>(initialMarkers);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(center);
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null);
  const [showRoute, setShowRoute] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  // Reset selected marker and stale state whenever destination changes
  useEffect(() => {
    setSelectedMarker(null);
    setRoutePlan(null);
    setShowRoute(false);
    setActiveCategory("All");
    setMapCenter(center ?? null);
    setMarkers([]);
  }, [destination, center]);

  // Fetch verified map markers, center coordinates, and route metrics
  useEffect(() => {
    let isCancelled = false;
    async function loadMapData() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/map?destination=${encodeURIComponent(destination)}&category=${encodeURIComponent(
            activeCategory
          )}&calculateRoute=true`
        );
        if (res.ok && !isCancelled) {
          const json = await res.json();
          if (json.success) {
            const nextMarkers: MapMarker[] = json.markers || [];
            setMarkers(nextMarkers);
            if (isValidCoordPair(json.center)) {
              setMapCenter(json.center);
            }
            setRoutePlan(json.routePlan || null);
            setSelectedMarker((prev) => {
              if (prev && nextMarkers.some((m) => m.id === prev.id)) return prev;
              return nextMarkers[0] || null;
            });
          }
        }
      } catch (err) {
        console.warn("Map API load error:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    loadMapData();
    return () => {
      isCancelled = true;
    };
  }, [destination, activeCategory]);

  const activeMarker = selectedMarker || markers[0] || null;
  const focusCoords = isValidCoordPair(activeMarker?.coordinates)
    ? activeMarker!.coordinates
    : isValidCoordPair(mapCenter)
      ? mapCenter
      : null;

  const handleSelectMarker = (m: MapMarker) => {
    setSelectedMarker(m);
    onMarkerSelect?.(m);
  };

  const handleCopyCoords = (coords: { lat: number; lng: number }) => {
    const text = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getMarkerIcon = (cat: string, className = "w-4 h-4") => {
    switch (cat) {
      case "Hotels":
        return <Hotel className={`${className} text-emerald-500`} />;
      case "Food":
        return <Utensils className={`${className} text-orange-500`} />;
      case "Transport":
      case "Rentals":
        return <Car className={`${className} text-blue-500`} />;
      case "Medical":
        return <HeartPulse className={`${className} text-red-500`} />;
      case "Police":
      case "Emergency":
        return <ShieldAlert className={`${className} text-amber-500`} />;
      case "ATMs":
        return <CreditCard className={`${className} text-cyan-500`} />;
      case "Fuel":
        return <Fuel className={`${className} text-yellow-500`} />;
      case "Shopping":
        return <ShoppingBag className={`${className} text-purple-500`} />;
      default:
        return <MapPin className={`${className} text-primary`} />;
    }
  };

  const mapZoom = activeMarker ? 15 : 12;

  return (
    <div className="w-full space-y-6">
      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => {
                setActiveCategory(cat.id);
                setSelectedMarker(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-300 border ${
                isActive
                  ? "bg-primary text-white border-primary shadow-lg shadow-primary/20 scale-105"
                  : "bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Main Map Container */}
      <div className="relative w-full h-[600px] md:h-[680px] rounded-[2.5rem] overflow-hidden border border-border/60 shadow-2xl bg-card flex flex-col md:flex-row">
        {/* Left Side: Verified Coordinate-Anchored Map Iframe */}
        <div className="flex-1 relative bg-muted overflow-hidden min-h-[350px]">
          {focusCoords ? (
            <iframe
              key={`${destination}-${focusCoords.lat.toFixed(5)}-${focusCoords.lng.toFixed(5)}-${activeCategory}`}
              className="absolute inset-0 w-full h-full opacity-95 transition-all duration-500"
              src={`https://maps.google.com/maps?q=${focusCoords.lat},${focusCoords.lng}&ll=${focusCoords.lat},${focusCoords.lng}&z=${mapZoom}&output=embed`}
              title={`Map of ${activeMarker?.name || destination}`}
              loading="lazy"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm font-medium p-6 text-center">
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading verified coordinates for {destination}...
                </span>
              ) : (
                `Verified map coordinates are unavailable for ${destination}.`
              )}
            </div>
          )}

          {/* Floating Map Badge & Route Toggle */}
          <div className="absolute top-4 left-4 z-20 flex flex-wrap gap-2">
            <span className="px-4 py-1.5 rounded-full bg-background/90 backdrop-blur-md border border-border/50 text-[10px] font-black uppercase tracking-wider text-foreground shadow-lg flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-primary" /> {destination} ({markers.length} verified)
            </span>
            {routePlan && (
              <button
                onClick={() => setShowRoute(!showRoute)}
                className={`px-4 py-1.5 rounded-full backdrop-blur-md border text-[10px] font-black uppercase tracking-wider shadow-lg flex items-center gap-1.5 transition-all ${
                  showRoute
                    ? "bg-primary text-white border-primary"
                    : "bg-background/90 text-foreground border-border/50 hover:bg-muted"
                }`}
              >
                <Route className="w-3.5 h-3.5" /> {showRoute ? "Hide Route" : "Day Route"}
              </button>
            )}
          </div>

          {/* Empty category helper note when center map is still valid */}
          {!loading && markers.length === 0 && focusCoords && (
            <div className="absolute bottom-6 left-6 z-20 bg-background/95 backdrop-blur-md border border-border/60 px-4 py-2.5 rounded-2xl shadow-lg text-xs font-medium text-muted-foreground">
              No verified <span className="font-bold text-foreground">{activeCategory}</span> listings returned nearby for {destination}. Showing destination center ({focusCoords.lat.toFixed(4)}, {focusCoords.lng.toFixed(4)}).
            </div>
          )}

          {/* Map Overlay Route Summary Pill */}
          {showRoute && routePlan && (
            <div className="absolute bottom-6 left-6 right-6 md:right-auto z-20 bg-background/95 backdrop-blur-xl border border-border/60 p-4 rounded-2xl shadow-2xl max-w-md">
              <div className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">
                Verified POI Distance Estimate
              </div>
              <div className="text-xs font-bold text-foreground flex flex-wrap items-center gap-3 mb-2">
                <span>{routePlan.metrics.totalDistanceKm} km total</span>
                <span>•</span>
                <span>~{routePlan.metrics.formattedDriving} drive</span>
                <span>•</span>
                <span>~{routePlan.metrics.formattedWalking} walk</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 text-[9px] font-bold text-muted-foreground">
                {routePlan.waypoints.map((w, i) => (
                  <span key={i} className="px-2 py-0.5 bg-muted rounded border shrink-0">
                    {i + 1}. {w.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Spot Detail & Marker Explorer List */}
        <div className="w-full md:w-[380px] lg:w-[420px] bg-card border-l border-border/50 flex flex-col h-full overflow-hidden">
          {activeMarker && (
            <div className="p-5 border-b border-border/50 bg-muted/20 space-y-3.5 shrink-0">
              <div className="flex items-start gap-3.5">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border border-border/40 bg-muted shrink-0 flex items-center justify-center">
                  {activeMarker.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeMarker.image}
                      alt={activeMarker.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getMarkerIcon(activeMarker.category, "w-7 h-7")
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                      {getMarkerIcon(activeMarker.category, "w-3 h-3")} {activeMarker.subCategory || activeMarker.category}
                    </span>
                    {activeMarker.verified && (
                      <span className="bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full text-[9px] font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    )}
                  </div>
                  <h4 className="text-base font-black font-headline truncate leading-tight">
                    {activeMarker.name}
                  </h4>
                  <div className="text-[11px] text-muted-foreground font-medium mt-0.5">
                    {activeMarker.distance || destination} •{" "}
                    {activeMarker.coordinates.lat.toFixed(4)}, {activeMarker.coordinates.lng.toFixed(4)}
                  </div>
                </div>
              </div>

              {activeMarker.description && (
                <p className="text-xs text-muted-foreground font-medium leading-relaxed line-clamp-2">
                  {activeMarker.description}
                </p>
              )}

              {/* Actions: Google Maps, Apple Maps, Copy Coords */}
              <div className="flex items-center gap-2 pt-1">
                <Button size="sm" className="flex-1 rounded-xl h-9 text-[10px] font-black uppercase" asChild>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${activeMarker.coordinates.lat},${activeMarker.coordinates.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google Maps <ExternalLink className="w-3 h-3 ml-1" />
                  </a>
                </Button>
                <Button size="sm" variant="outline" className="flex-1 rounded-xl h-9 text-[10px] font-black uppercase" asChild>
                  <a
                    href={`https://maps.apple.com/?ll=${activeMarker.coordinates.lat},${activeMarker.coordinates.lng}&q=${encodeURIComponent(activeMarker.name)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Apple Maps <ExternalLink className="w-3 h-3 ml-1" />
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-xl h-9 w-9 p-0"
                  title="Copy Coordinates"
                  onClick={() => handleCopyCoords(activeMarker.coordinates)}
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-muted-foreground" />}
                </Button>
              </div>
            </div>
          )}

          {/* Marker List Scrollable */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-2 flex justify-between">
              <span>{activeCategory} ({markers.length})</span>
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            </div>

            {!loading && markers.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-dashed border-border/60 text-xs text-muted-foreground">
                No verified {activeCategory === "All" ? "places" : activeCategory.toLowerCase()} found in {destination}&apos;s radius.
              </div>
            ) : (
              markers.map((m) => {
                const isSelected = m.id === activeMarker?.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleSelectMarker(m)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all duration-200 flex items-center gap-3 ${
                      isSelected
                        ? "bg-primary/10 border-primary text-foreground shadow-md"
                        : "bg-background border-border/40 hover:bg-muted/50 hover:border-border"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                      {m.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.image} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        getMarkerIcon(m.category, "w-4 h-4")
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-muted-foreground mb-0.5">
                        <span className="truncate">{m.subCategory || m.category}</span>
                        {m.distance && <span className="shrink-0 ml-2">{m.distance}</span>}
                      </div>
                      <div className="text-xs font-bold text-foreground truncate">{m.name}</div>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isSelected ? "text-primary translate-x-0.5" : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
