"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef, useCallback, useMemo, memo } from "react";
import useEmblaCarousel from "embla-carousel-react";
import {
  Building, MapPin, Thermometer, Mountain, Users,
  Star, Map as MapIcon, Calendar, Zap, Hotel,
  ChevronRight, ChevronLeft, Clock, Tag,
  ArrowRight, ExternalLink, Heart, Share2,
  Navigation, Info, Compass, Coffee,
  Sun, Snowflake, Wind, Award, ShieldCheck,
  Wifi, Waves, Tv, Utensils, Trees, Tent,
  AlertTriangle, CheckCircle2, ShieldAlert, HeartPulse,
  Briefcase, Camera, Wallet, PhoneCall, Check,
  Activity, HelpCircle, AlertCircle, Sparkles, Moon
} from "lucide-react";
import { formatAltitude, getTemperatureRange, formatLocation } from "@/lib/destinations";
import { getDestinationUrl } from "@/lib/destinationRegistry";
import { ExplorerPoint } from "@/lib/explorer";
import { safeImageResolver } from "@/lib/imageUtils";
import { InteractiveSmartMap } from "@/components/ui/InteractiveSmartMap";
import { useAuthIntent } from "@/components/auth";

export function DestinationSkeleton() {
  return (
    <div className="w-full flex-col space-y-12 pb-12">
      <Skeleton className="w-full h-[520px] md:h-[640px] rounded-b-[3rem] md:rounded-b-[4rem] bg-zinc-200 dark:bg-zinc-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 max-w-7xl mx-auto px-6 -mt-20 relative z-30">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-[2.5rem] bg-zinc-200 dark:bg-zinc-800" />
        ))}
      </div>
      <div className="max-w-7xl mx-auto px-6 w-full">
        <Skeleton className="w-full h-[320px] rounded-[3rem] mt-12 bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

export function QuickFacts({ facts, destination }: { facts: any; destination: string }) {
  if (!facts) return null;

  const altitudeStr = formatAltitude(facts.altitude, destination);
  const tempObj = getTemperatureRange(destination, facts.temperature || facts.avgTemp);
  const locationStr = formatLocation(destination, facts.location);

  const factItems = [
    {
      icon: <Mountain className="w-7 h-7 text-indigo-500/90 stroke-[1.5]" />,
      label: "Altitude",
      value: altitudeStr,
    },
    {
      icon: <Calendar className="w-7 h-7 text-orange-500/90 stroke-[1.5]" />,
      label: "Best Time",
      value: facts.bestTime || "Check seasonal advisory",
    },
    {
      icon: <Thermometer className="w-7 h-7 text-red-500/90 stroke-[1.5]" />,
      label: "Temperature",
      value: tempObj.formatted,
    },
    {
      icon: <MapPin className="w-7 h-7 text-teal-500/90 stroke-[1.5]" />,
      label: "Location",
      value: locationStr,
    },
    ...(facts.safetyIndex
      ? [
          {
            icon: <ShieldCheck className="w-7 h-7 text-emerald-500/90 stroke-[1.5]" />,
            label: "Safety Index",
            value: facts.safetyIndex,
          },
        ]
      : []),
    ...(facts.internetQuality
      ? [
          {
            icon: <Wifi className="w-7 h-7 text-sky-500/90 stroke-[1.5]" />,
            label: "Internet",
            value: facts.internetQuality,
          },
        ]
      : []),
    ...(facts.aqi
      ? [
          {
            icon: <Wind className="w-7 h-7 text-amber-500/90 stroke-[1.5]" />,
            label: "Air Quality",
            value: facts.aqi,
          },
        ]
      : []),
    ...(facts.currency
      ? [
          {
            icon: <Wallet className="w-7 h-7 text-purple-500/90 stroke-[1.5]" />,
            label: "Currency / Language",
            value: facts.currency,
          },
        ]
      : []),
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 -mt-12 md:-mt-16 relative z-10 px-2">
      {factItems.map((f, i) => (
        <div
          key={i}
          className="bg-card/90 backdrop-blur-2xl shadow-xl border border-border/50 rounded-[2.5rem] p-6 md:p-7 flex flex-row items-center justify-between hover:-translate-y-2 hover:shadow-primary/10 transition-all duration-500 ease-out group cursor-default"
        >
          <div className="flex flex-col justify-center gap-1.5 min-w-0 pr-2">
            <span className="text-[10px] text-muted-foreground uppercase font-black tracking-[0.25em] opacity-70 leading-none">
              {f.label}
            </span>
            <span 
              className="font-black text-lg md:text-xl text-foreground leading-none tracking-tight truncate"
              title={typeof f.value === 'string' ? f.value : undefined}
            >
              {f.value}
            </span>
          </div>
          <div className="bg-primary/5 p-4 rounded-2xl shrink-0 group-hover:scale-110 group-hover:bg-primary/10 group-hover:text-primary transition-all duration-500 ease-out flex items-center justify-center">
            {f.icon}
          </div>
        </div>
      ))}
    </div>
  );
}

export const MapExplorer = memo(function MapExplorer({ 
  points, 
  destination,
  center,
  activeIndex,
  onIndexChange
}: { 
  points: ExplorerPoint[]; 
  destination: string;
  center?: { lat: number; lng: number };
  activeIndex: number;
  onIndexChange: (idx: number) => void;
}) {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return <div className="h-[600px] w-full bg-muted/30 animate-pulse rounded-[3rem] border border-border/50" />;
  }

  // Map points to MapMarker format
  const mappedMarkers = points.map((p) => ({
    id: p.id,
    name: p.name,
    category: (p.type === "stay" ? "Hotels" : "Attractions") as any,
    subCategory: p.category,
    rating: p.rating,
    distance: p.duration,
    openingHours: p.bestTime,
    image: p.image,
    description: p.description,
    coordinates: p.coordinates,
  }));

  return (
    <div className="space-y-10 mt-20 mb-20">
      <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
        <div className="space-y-3 max-w-2xl text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary/10 text-primary rounded-full text-[10px] font-black uppercase tracking-[0.2em] animate-fade-in border border-primary/20 mx-auto lg:mx-0">
            <MapIcon className="w-4 h-4" /> Destination Discovery
          </div>
          <h3 className="text-4xl md:text-6xl font-black font-headline uppercase leading-[0.92] tracking-tighter">
            Navigate <span className="text-primary">{destination}</span> Like a Local
          </h3>
          <p className="text-muted-foreground font-medium text-lg">
            An interactive explorer syncing 9 verified categories — attractions, stays, dining, hospitals, police, ATMs, fuel stations, shopping, and transport in {destination}.
          </p>
        </div>
      </div>

      <InteractiveSmartMap destination={destination} initialMarkers={mappedMarkers} center={center || null} />
    </div>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Popular Places — Premium Exploration System
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// Shared Slider / Carousel Component
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Premium Carousel Component
 * High-performance horizontal slider with drag support, snapping, and glassmorphism controls.
 */
export function PremiumCarousel({ 
  children, 
  options = { align: 'start', skipSnaps: false, containScroll: 'trimSnaps', dragFree: false }
}: { 
  children: React.ReactNode; 
  options?: any;
}) {
  const [emblaRef, emblaApi] = useEmblaCarousel(options);
  const [prevBtnEnabled, setPrevBtnEnabled] = useState(false);
  const [nextBtnEnabled, setNextBtnEnabled] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const scrollPrev = useCallback(() => emblaApi && emblaApi.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi && emblaApi.scrollNext(), [emblaApi]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setPrevBtnEnabled(emblaApi.canScrollPrev());
    setNextBtnEnabled(emblaApi.canScrollNext());
  }, [emblaApi]);

  const onPointerDown = useCallback(() => setIsDragging(false), []);
  const onDrag = useCallback(() => setIsDragging(true), []);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    emblaApi.on('pointerDown', onPointerDown);
    emblaApi.on('pointerUp', () => setTimeout(() => setIsDragging(false), 50));
    emblaApi.on('drag' as any, onDrag);

    // Keyboard navigation
    const handleKeydown = (e: KeyboardEvent) => {
      // Only trigger if the carousel is partially in the viewport to avoid multiple carousels scrolling
      const rect = emblaApi.rootNode().getBoundingClientRect();
      const inView = rect.top < window.innerHeight && rect.bottom > 0;
      if (!inView) return;

      if (e.key === 'ArrowLeft') scrollPrev();
      if (e.key === 'ArrowRight') scrollNext();
    };

    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [emblaApi, onSelect, onPointerDown, onDrag, scrollPrev, scrollNext]);

  // Prevent accidental clicks while dragging
  const handleClickCapture = useCallback(
    (e: React.MouseEvent) => {
      if (isDragging) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    [isDragging]
  );

  return (
    <div className="relative w-full group/slider select-none">
      <div 
        className="overflow-hidden cursor-grab active:cursor-grabbing -mx-4 px-4" 
        ref={emblaRef}
        onClickCapture={handleClickCapture}
      >
        <div className="flex gap-4 sm:gap-6 py-8">
          {children}
        </div>
      </div>

      {/* Premium Centered Navigation Buttons */}
      <button
        onClick={scrollPrev}
        disabled={!prevBtnEnabled}
        className={`absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 z-40 w-12 h-12 rounded-full bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-white/40 dark:border-white/10 flex items-center justify-center text-foreground shadow-2xl transition-all duration-300 group/btn ${
          !prevBtnEnabled ? "opacity-20 cursor-not-allowed" : "hover:scale-110 hover:bg-primary hover:text-white"
        }`}
        aria-label="Previous slide"
      >
        <ChevronLeft className="w-6 h-6 transition-transform group-hover/btn:-translate-x-0.5" />
      </button>
      
      <button
        onClick={scrollNext}
        disabled={!nextBtnEnabled}
        className={`absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-40 w-12 h-12 rounded-full bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-white/40 dark:border-white/10 flex items-center justify-center text-foreground shadow-2xl transition-all duration-300 group/btn ${
          !nextBtnEnabled ? "opacity-20 cursor-not-allowed" : "hover:scale-110 hover:bg-primary hover:text-white"
        }`}
        aria-label="Next slide"
      >
        <ChevronRight className="w-6 h-6 transition-transform group-hover/btn:translate-x-0.5" />
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Redesigned Compact PlaceCard
// ─────────────────────────────────────────────────────────────────────────────
export const PlaceCard = memo(function PlaceCard({ 
  place, 
  destination,
  isActive,
  onClick,
  onViewDetails
}: { 
  place: ExplorerPoint; 
  destination: string;
  isActive?: boolean;
  onClick?: () => void;
  onViewDetails: (place: any) => void;
}) {
  return (
    <div 
      className={`group relative flex-none w-[320px] sm:w-[380px] bg-card border border-border/50 rounded-[2rem] overflow-hidden transition-all duration-700 hover:shadow-2xl hover:shadow-primary/5 cursor-pointer ${
        isActive ? "ring-2 ring-primary ring-offset-4 ring-offset-background" : ""
      }`}
      onClick={onClick}
    >
      {/* Image Area - 16:10 Ratio */}
      <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-slate-800 via-violet-950 to-slate-900">
        {safeImageResolver(place.image, `${place.name} ${destination}`) && (
          <img
            src={safeImageResolver(place.image, `${place.name} ${destination}`)}
            alt={place.name}
            className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        
        {/* Top Badges */}
        <div className="absolute top-4 left-4 flex items-center gap-2">
          <div className="bg-white/10 backdrop-blur-md border border-white/20 text-white px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-xl">
             {place.category}
          </div>
          {typeof place.rating === "number" && place.rating > 0 && (
            <div className="flex items-center gap-1 bg-primary text-white px-2 py-0.5 rounded-lg text-[9px] font-black shadow-lg">
               <Star className="w-3 h-3 fill-current" /> {place.rating.toFixed(1)}
            </div>
          )}
        </div>

        {/* Overlay Content */}
        <div className="absolute bottom-4 left-5 right-5 space-y-1">
          <div className="flex items-center gap-1 text-white/70">
             <MapPin className="w-3 h-3" />
             <span className="text-[9px] font-black uppercase tracking-widest">{place.duration}</span>
          </div>
          <h4 className="text-xl font-black font-headline text-white uppercase tracking-tighter leading-none group-hover:text-primary transition-colors">
            {place.name}
          </h4>
        </div>
      </div>

      {/* Description Area - Compact */}
      <div className="p-5 space-y-4">
        <p className="text-muted-foreground text-xs font-medium leading-relaxed line-clamp-2">
          {place.description}
        </p>
        
        <div className="flex items-center justify-between pt-4 border-t border-border/50">
           <div className="flex gap-1.5">
              {place.tags?.slice(0, 2).map((tag, i) => (
                <span key={i} className="px-2 py-0.5 bg-muted rounded-md text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                  {tag}
                </span>
              ))}
           </div>
           <button 
             onClick={(e) => { e.stopPropagation(); onViewDetails(place); }}
             className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-md"
           >
             <ArrowRight className="w-4 h-4" />
           </button>
        </div>
      </div>
    </div>
  );
});

export const PopularPlaces = memo(function PopularPlaces({
  places,
  destination,
  activeIndex,
  onIndexChange,
  onPlaceClick
}: {
  places: ExplorerPoint[];
  destination: string;
  activeIndex: number;
  onIndexChange: (idx: number) => void;
  onPlaceClick: (place: any) => void;
}) {
  const [filter, setFilter] = useState("All");
  
  // CONCEPTUAL FIX: Filter out stays from Popular Places / Hidden Gems
  const attractionsOnly = useMemo(() => places.filter(p => p.type !== 'stay'), [places]);
  
  const categories = useMemo(() => ["All", ...new Set(attractionsOnly.map(p => p.category))].slice(0, 8), [attractionsOnly]);
  const filteredPlaces = useMemo(() => filter === "All" ? attractionsOnly : attractionsOnly.filter(p => p.category === filter), [filter, attractionsOnly]);

  if (attractionsOnly.length === 0) return null;

  return (
    <div className="space-y-10 mt-20 mb-20">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 text-primary rounded-full text-[10px] font-black uppercase tracking-[0.2em]">
            <Compass className="w-4 h-4" /> Destination Highlights
          </div>
          <h3 className="text-4xl md:text-6xl font-black font-headline uppercase leading-[0.92] tracking-tighter">
            Explore <span className="text-primary">Iconic</span> Attractions in {destination}
          </h3>
          <p className="text-lg md:text-xl text-muted-foreground font-medium leading-relaxed">
            From legendary landmarks to secretive local favorites, explore the most immersive experiences {destination} has to offer.
          </p>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap gap-2 lg:justify-end">
          {categories.map(cat => (
            <button 
              key={cat} 
              onClick={() => setFilter(cat)}
              className={`px-6 py-2.5 rounded-full text-[9px] font-black uppercase tracking-[0.2em] border transition-all duration-500 whitespace-nowrap ${
                filter === cat 
                  ? "bg-primary text-white border-primary shadow-lg scale-105" 
                  : "bg-background hover:bg-muted border-border hover:border-primary/30"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Places Slider */}
      <PremiumCarousel>
        {filteredPlaces.map((place) => {
          const globalIndex = places.indexOf(place);
          const isActive = globalIndex === activeIndex;

          return (
            <PlaceCard 
              key={place.id}
              place={place}
              destination={destination}
              isActive={isActive}
              onClick={() => {
                onIndexChange(globalIndex);
                document.getElementById('map-explorer')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onViewDetails={onPlaceClick}
            />
          );
        })}
      </PremiumCarousel>
    </div>
  );
});


// ─────────────────────────────────────────────────────────────────────────────
// Trip Planner CTA
// ─────────────────────────────────────────────────────────────────────────────
export function TripPlannerCTA({ destination }: { destination: string }) {
  const router = useRouter();
  const { requireAuth } = useAuthIntent();

  // Prefetch /chat route bundle on mount for instant sub-300ms navigation
  useEffect(() => {
    router.prefetch('/chat');
  }, [router]);

  return (
    <div className="w-full bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 rounded-[2rem] p-8 md:p-12 text-white shadow-2xl mt-16 relative overflow-hidden">
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-72 h-72 bg-white/10 rounded-full blur-3xl" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 bg-black/10 rounded-full blur-3xl" />

      <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-10">
        <div className="flex-1">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white/20 backdrop-blur-md rounded-full text-xs font-bold uppercase tracking-wider mb-5 border border-white/30">
            <Zap className="w-3 h-3" /> AI-Powered Trip Planner
          </div>
          <h3 className="text-3xl md:text-5xl font-bold font-headline mb-4 leading-tight">
            Plan your perfect trip<br />in seconds
          </h3>
          <p className="text-blue-100 text-base md:text-lg max-w-lg mb-6">
            Our AI crafts personalized daily itineraries based on your interests, budget, and travel style — specific to {destination}.
          </p>
          <div className="flex flex-col gap-3">
            {[
              `Plan a budget-friendly ${destination} trip with friends`,
              `Create a 5-day adventure-focused itinerary for ${destination}`,
              `Suggest a ₹5000 per person budget trip to ${destination}`,
              `Plan a relaxing ${destination} trip with scenic spots and cafes`,
              `Build a short 3-day ${destination} itinerary with must-visit places`
            ].map((text) => (
              <button
                key={text}
                onClick={() => requireAuth({ route: '/chat', prompt: text, query: text, destination, type: 'plan_trip' })}
                className="px-6 py-3 rounded-full bg-white/20 hover:bg-white/30 transition text-left text-sm font-medium border border-white/10"
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {/* Mock chat preview */}
        <div className="hidden lg:flex flex-col w-[300px] bg-white text-black p-4 rounded-2xl shadow-2xl rotate-2 hover:rotate-0 transition-transform duration-500 border border-border shrink-0">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-sm">Trip Assistant</p>
              <p className="text-[10px] text-muted-foreground">Online · Ready</p>
            </div>
          </div>
          <div className="bg-muted p-3 rounded-xl rounded-tl-none text-sm mb-3">
            Planning a trip to {destination}? I can build your itinerary!
          </div>
          <div className="bg-blue-500 text-white p-3 rounded-xl rounded-tr-none text-sm self-end mb-3 ml-8">
            Yes! 4 days, adventure focus.
          </div>
          <div className="bg-muted p-3 rounded-xl rounded-tl-none text-sm">
            Perfect. Day 1 is ready. Shall I add hotel options?
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Adventure Activities — Premium Seasonal Experience System
// ─────────────────────────────────────────────────────────────────────────────

const ActivityCard = memo(({ 
  activity, 
  destination,
  onViewDetails
}: { 
  activity: any; 
  destination: string;
  onViewDetails?: (place: any) => void;
}) => {
  const { requireAuth } = useAuthIntent();

  const getSeasonBadge = (season: string) => {
    const config: any = {
      'Summer': { icon: <Sun className="w-3 h-3" />, class: 'bg-orange-500/10 text-orange-600 border-orange-500/20' },
      'Winter': { icon: <Snowflake className="w-3 h-3" />, class: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
      'All-Season': { icon: <Wind className="w-3 h-3" />, class: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20' }
    };
    const c = config[season] || config['All-Season'];
    return (
      <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${c.class}`}>
        {c.icon} {season}
      </div>
    );
  };

  return (
    <div 
      className="group relative flex-none w-[320px] sm:w-[380px] bg-card border border-border/50 rounded-[2rem] overflow-hidden transition-all duration-700 hover:shadow-2xl hover:shadow-primary/5 flex flex-col h-full cursor-pointer"
      onClick={() => onViewDetails?.(activity)}
    >
      {/* Image Area - 16:10 Ratio */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-slate-800 via-violet-950 to-slate-900">
        {safeImageResolver(activity.image, `${activity.name} ${destination}`) && (
          <img
            src={safeImageResolver(activity.image, `${activity.name} ${destination}`)}
            alt={activity.name}
            className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        
        {/* Top Badges */}
        <div className="absolute top-4 left-4 flex flex-col gap-2">
           {getSeasonBadge(activity.season)}
           <div className="bg-white/10 backdrop-blur-md border border-white/20 text-white px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest shadow-xl">
             {activity.category}
           </div>
        </div>

        <div className="absolute bottom-4 left-5 right-5 flex justify-between items-end">
           <div className="space-y-0.5">
              <div className="flex items-center gap-1 text-white/70">
                 <MapPin className="w-3 h-3" />
                 <span className="text-[9px] font-black uppercase tracking-widest">{activity.location || destination}</span>
              </div>
              <h4 className="text-xl font-black font-headline text-white uppercase tracking-tighter leading-none group-hover:text-primary transition-colors">
                {activity.name}
              </h4>
           </div>
           {typeof activity.rating === "number" && activity.rating > 0 && (
             <div className="flex items-center gap-1 bg-primary text-white px-2 py-0.5 rounded-lg text-[9px] font-black shadow-lg">
               <Star className="w-3 h-3 fill-current" /> {activity.rating}
             </div>
           )}
        </div>
      </div>

      {/* Content Section */}
      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <p className="text-muted-foreground text-xs font-medium leading-relaxed line-clamp-2">
            {activity.description}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {(activity.bestFor || ['Adventure']).slice(0, 2).map((tag: string, i: number) => (
              <span key={i} className="px-2 py-0.5 bg-muted rounded-md text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border/50">
          <div>
             <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Starts from</span>
             <p className="text-lg font-black text-foreground leading-none mt-1">{activity.price || 'On Request'}</p>
          </div>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              requireAuth({ route: '/chat', destination, prompt: `Tell me about ${activity.name}`, type: 'plan_trip' });
            }}
            className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-md"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
});

export function AdventureActivities({ 
  activities, 
  destination,
  onViewDetails
}: { 
  activities: any[]; 
  destination: string;
  onViewDetails?: (place: any) => void;
}) {
  const [activeSeason, setActiveSeason] = useState('All');
  const [activeCategory, setActiveCategory] = useState('All');
  const { requireAuth } = useAuthIntent();

  if (!activities || activities.length === 0) return null;

  const seasons = ['All', 'Summer', 'Winter', 'All-Season'];
  const categories = ['All', ...new Set(activities.map(a => a.category))].slice(0, 6);

  const filtered = activities.filter(a => {
    const seasonMatch = activeSeason === 'All' || a.season === activeSeason;
    const categoryMatch = activeCategory === 'All' || a.category === activeCategory;
    return seasonMatch && categoryMatch;
  });

  return (
    <div className="space-y-10 mt-20 relative scroll-mt-28">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-end gap-10">
        <div className="space-y-4 max-w-2xl text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-500/10 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-indigo-500/20 mx-auto lg:mx-0">
            <Zap className="w-4 h-4" /> Adventure & Experiences
          </div>
          <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
            Unforgettable <span className="text-primary">Journeys</span>
          </h3>
          <p className="text-muted-foreground font-medium text-lg leading-relaxed">
            From adrenaline-pumping treks to serene cultural immersion.
          </p>
        </div>

        <div className="flex flex-col items-end gap-4 w-full lg:w-auto">
          {/* Season Filters - Compact */}
          <div className="flex p-1 bg-muted/50 rounded-xl border border-border/50">
            {seasons.map(s => (
              <button
                key={s}
                onClick={() => setActiveSeason(s)}
                className={`px-4 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all duration-300 ${
                  activeSeason === s 
                    ? "bg-white dark:bg-zinc-900 text-primary shadow-lg scale-105" 
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          
          {/* Category Chips */}
          <div className="flex flex-wrap gap-2 justify-center lg:justify-end">
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setActiveCategory(c)}
                className={`px-4 py-1.5 rounded-full text-[8px] font-black uppercase tracking-widest border transition-all duration-300 ${
                  activeCategory === c 
                    ? "bg-primary text-white border-primary shadow-md" 
                    : "bg-background text-muted-foreground border-border hover:border-primary/50"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Activities Slider */}
      {filtered.length > 0 ? (
        <PremiumCarousel>
          {filtered.map((activity, idx) => (
            <ActivityCard key={idx} activity={activity} destination={destination} onViewDetails={onViewDetails} />
          ))}
        </PremiumCarousel>
      ) : (
        <div className="h-64 flex flex-col items-center justify-center space-y-4 bg-muted/20 rounded-[2rem] border border-dashed border-border/50">
           <ShieldCheck className="w-10 h-10 text-muted-foreground/30" />
           <div className="text-center">
             <h4 className="text-sm font-black font-headline uppercase tracking-tighter">No experiences found</h4>
           </div>
           <Button variant="outline" className="rounded-full font-black uppercase tracking-widest text-[9px] h-9" onClick={() => { setActiveSeason('All'); setActiveCategory('All'); }}>
             Reset Filters
           </Button>
        </div>
      )}

      {/* Footer Action */}
      <div className="flex flex-col items-center pt-12 space-y-6">
         <div className="h-px w-24 bg-border/50" />
         <button
           onClick={() => requireAuth({ route: '/chat', destination, prompt: 'activities', type: 'plan_trip' })}
           className="px-12 h-16 rounded-full border-2 border-primary/30 text-primary font-black uppercase tracking-[0.3em] text-[10px] hover:bg-primary hover:text-white transition-all shadow-xl shadow-black/5 flex items-center gap-2"
         >
           Browse All {destination} Experiences <ChevronRight className="w-5 h-5" />
         </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Stay Recommendations — with real price, rating, and View Deal CTA
// ─────────────────────────────────────────────────────────────────────────────
const StayCard = memo(({ 
  hotel, 
  destination,
  onViewDetails
}: { 
  hotel: any; 
  destination: string;
  onViewDetails?: (place: any) => void;
}) => {
  const { requireAuth } = useAuthIntent();

  const getAmenityIcon = (amenity: string) => {
    const low = amenity?.toLowerCase() || '';
    if (low.includes('wifi')) return <Wifi className="w-3.5 h-3.5" />;
    if (low.includes('pool') || low.includes('river')) return <Waves className="w-3.5 h-3.5" />;
    if (low.includes('tv')) return <Tv className="w-3.5 h-3.5" />;
    if (low.includes('food') || low.includes('breakfast')) return <Utensils className="w-3.5 h-3.5" />;
    if (low.includes('view') || low.includes('mountain')) return <Mountain className="w-3.5 h-3.5" />;
    return <ShieldCheck className="w-3.5 h-3.5" />;
  };

  return (
    <div 
      className="group relative flex-none w-[320px] sm:w-[380px] bg-card border border-border/50 rounded-[2rem] overflow-hidden transition-all duration-700 hover:shadow-2xl hover:shadow-primary/5 flex flex-col h-full cursor-pointer"
      onClick={() => onViewDetails?.(hotel)}
    >
      {/* Image Area - 16:10 Ratio */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-slate-800 via-violet-950 to-slate-900">
        {safeImageResolver(hotel.image, `${hotel.name} ${destination}`) && (
          <img
            src={safeImageResolver(hotel.image, `${hotel.name} ${destination}`)}
            alt={hotel.name}
            className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        
        {/* Badges */}
        <div className="absolute top-4 left-4">
           <div className="bg-white/10 backdrop-blur-md border border-white/20 text-white px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest shadow-xl">
             {hotel.type || 'Stay'}
           </div>
        </div>

        {typeof hotel.rating === "number" && hotel.rating > 0 && (
          <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
             <div className="flex items-center gap-1 bg-emerald-500 text-white px-2 py-0.5 rounded-lg text-[9px] font-black shadow-lg">
               <Star className="w-3 h-3 fill-current" /> {hotel.rating.toFixed(1)}
             </div>
          </div>
        )}

        <div className="absolute bottom-4 left-5 right-5 space-y-0.5">
           <div className="flex items-center gap-1 text-white/70">
              <MapPin className="w-3 h-3" />
              <span className="text-[9px] font-black uppercase tracking-widest">{destination}</span>
           </div>
           <h4 className="text-xl font-black font-headline text-white uppercase tracking-tighter leading-none group-hover:text-primary transition-colors">
             {hotel.name}
           </h4>
        </div>
      </div>

      {/* Content Section */}
      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <p className="text-muted-foreground text-xs font-medium leading-relaxed line-clamp-2">
            {hotel.description}
          </p>

          <div className="grid grid-cols-2 gap-2">
             {(hotel.amenities || ['Wifi', 'View']).slice(0, 4).map((amenity: string, i: number) => (
               <div key={i} className="flex items-center gap-1.5 text-muted-foreground">
                  {getAmenityIcon(amenity)}
                  <span className="text-[8px] font-black uppercase tracking-widest truncate">{amenity}</span>
               </div>
             ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border/50">
          <div>
             <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Starts from</span>
             <p className="text-lg font-black text-foreground leading-none mt-1">
               {(hotel.priceRange || hotel.price || 'On Request')
                 .replace(/[?₱]/g, '₹')
                 .replace(/^₹*1(?=\d{3,})/, '₹')
                 .replace(/₹+/g, '₹')}
             </p>
          </div>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              requireAuth({ route: '/chat', destination, prompt: `Book ${hotel.name}`, type: 'plan_trip' });
            }}
            className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-md"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
});

export function StayRecommendations({ 
  hotels, 
  destination,
  onViewDetails
}: { 
  hotels: any[]; 
  destination: string;
  onViewDetails?: (place: any) => void;
}) {
  const [activeFilter, setActiveFilter] = useState('All');

  if (!hotels || hotels.length === 0) return null;

  const filters = ['All', 'Luxury', 'Budget', 'Hostel', 'Homestay'];
  
  const filtered = hotels.filter(h => {
    if (activeFilter === 'All') return true;
    const type = h.type?.toLowerCase() || '';
    const tags = Array.isArray(h.tags) ? h.tags.map((t: string) => t?.toLowerCase()) : [];
    const search = activeFilter.toLowerCase();
    return type.includes(search) || tags.some((t: string) => t?.includes(search));
  });

  return (
    <div className="space-y-10 mt-20 relative scroll-mt-28">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-end gap-10">
        <div className="space-y-4 max-w-2xl text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-600 rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-emerald-500/20 mx-auto lg:mx-0">
            <Hotel className="w-4 h-4" /> Luxury Retreats & Stays
          </div>
          <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
            Find Your <span className="text-emerald-500">Sanctuary</span>
          </h3>
          <p className="text-muted-foreground font-medium text-lg leading-relaxed">
            Curated accommodations that define your {destination} experience.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 justify-center lg:justify-end">
          {filters.map(f => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-4 py-1.5 rounded-full text-[8px] font-black uppercase tracking-widest border transition-all duration-300 ${
                activeFilter === f 
                  ? "bg-emerald-500 text-white border-emerald-500 shadow-md scale-105" 
                  : "bg-muted/50 text-muted-foreground border-border hover:border-emerald-500/50 hover:text-emerald-500"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Stays Slider */}
      {filtered.length > 0 ? (
        <PremiumCarousel>
          {filtered.map((hotel, idx) => (
            <StayCard key={idx} hotel={hotel} destination={destination} onViewDetails={onViewDetails} />
          ))}
        </PremiumCarousel>
      ) : (
        <div className="h-64 flex flex-col items-center justify-center space-y-4 bg-muted/20 rounded-[2rem] border border-dashed border-border/50">
           <ShieldCheck className="w-10 h-10 text-muted-foreground/30" />
           <div className="text-center">
             <h4 className="text-sm font-black font-headline uppercase tracking-tighter">No stays found</h4>
           </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Itinerary — day-by-day cards
// ─────────────────────────────────────────────────────────────────────────────
export function ItinerarySection({ 
  itinerary, 
  destination,
  onLocationClick
}: { 
  itinerary: any[]; 
  destination: string;
  onLocationClick?: (name: string) => void;
}) {
  const [expandedDay, setExpandedDay] = useState<number | null>(1);

  if (!itinerary || itinerary.length === 0) return null;

  const getVibeIcon = (vibe: string) => {
    switch (vibe) {
      case 'Adventure-packed': return <Zap className="w-4 h-4" />;
      case 'Relaxed': return <Coffee className="w-4 h-4" />;
      case 'Cultural': return <Users className="w-4 h-4" />;
      case 'Scenic': return <Mountain className="w-4 h-4" />;
      default: return <Compass className="w-4 h-4" />;
    }
  };

  const getTransportIcon = (type?: string) => {
    const t = type?.toLowerCase() || '';
    if (t.includes('cab') || t.includes('taxi')) return <Hotel className="w-3.5 h-3.5" />; // Using Hotel as Car fallback
    if (t.includes('bike') || t.includes('scooter')) return <Wind className="w-3.5 h-3.5" />;
    if (t.includes('walking') || t.includes('trekking')) return <Navigation className="w-3.5 h-3.5" />;
    return <Clock className="w-3.5 h-3.5" />;
  };

  return (
    <div className="space-y-10 mt-20 relative scroll-mt-28">
      <div className="flex flex-col items-center text-center space-y-4 mb-16">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-500/10 text-indigo-500 rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-indigo-500/20">
          <Calendar className="w-4 h-4" /> Smart AI Planner
        </div>
        <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
          Your <span className="text-primary">Optimized</span> Journey
        </h3>
        <p className="text-muted-foreground max-w-2xl font-medium text-lg leading-relaxed">
          A high-performance route through {destination}, optimized for distance, timing, and immersive experiences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Days Navigation */}
        <div className="lg:col-span-4 space-y-4">
          {itinerary.map((day, idx) => (
            <button
              key={idx}
              onClick={() => setExpandedDay(day.day)}
              className={`w-full text-left p-6 rounded-[2rem] border transition-all duration-500 flex items-center gap-6 group ${
                expandedDay === day.day 
                ? "bg-primary text-white border-primary shadow-2xl shadow-primary/20 scale-[1.02]" 
                : "bg-card border-border/50 hover:border-primary/30 hover:bg-muted/50"
              }`}
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl transition-colors ${
                expandedDay === day.day ? "bg-white/20" : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white"
              }`}>
                {day.day}
              </div>
              <div className="flex-1 min-w-0">
                <div className={`flex items-center gap-2 text-[9px] font-black uppercase tracking-widest mb-1 ${
                  expandedDay === day.day ? "text-white/70" : "text-primary"
                }`}>
                  {getVibeIcon(day.vibe)}
                  {day.vibe} • {day.duration || 'Full Day'}
                </div>
                <h4 className="font-black font-headline uppercase text-lg leading-tight truncate">{day.title}</h4>
              </div>
            </button>
          ))}
        </div>

        {/* Expanded Timeline View */}
        <div className="lg:col-span-8 bg-card border border-border/50 rounded-[3.5rem] p-8 md:p-12 shadow-2xl shadow-black/5 min-h-[600px] relative overflow-hidden group/timeline">
          {itinerary.map((day) => day.day === expandedDay && (
            <div key={day.day} className="animate-in fade-in slide-in-from-right-8 duration-700">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-border/50 pb-8">
                <div>
                  <h4 className="text-3xl md:text-5xl font-black font-headline uppercase tracking-tighter text-primary">{day.title}</h4>
                  <div className="flex flex-wrap gap-4 mt-4">
                    {day.places.map((p: string, i: number) => (
                      <button 
                        key={i} 
                        onClick={() => onLocationClick?.(p)}
                        className="text-[10px] font-black uppercase tracking-widest bg-muted px-3 py-1 rounded-full border border-border/50 hover:bg-primary hover:text-white transition-all"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-right shrink-0">
                   <div className="text-muted-foreground text-[10px] font-black uppercase tracking-widest mb-1">Recommended Vibe</div>
                   <div className="flex items-center gap-2 text-primary font-black uppercase tracking-widest text-xs justify-end">
                      {getVibeIcon(day.vibe)} {day.vibe}
                   </div>
                </div>
              </div>

              {/* Timeline Track */}
              <div className="space-y-12 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gradient-to-b before:from-primary before:via-primary/20 before:to-transparent">
                {day.schedule?.map((item: any, i: number) => (
                  <div key={i} className="relative pl-12 group/item">
                    {/* Node */}
                    <div className="absolute left-0 top-1 w-6 h-6 rounded-full border-4 border-background bg-primary shadow-lg z-10 group-hover/item:scale-125 transition-transform duration-300" />
                    
                    <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-10">
                      <div className="w-24 shrink-0">
                         <div className="text-sm font-black font-headline text-primary mb-1">{item.time}</div>
                         {item.duration && <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{item.duration}</div>}
                      </div>
                      
                      <div className="flex-1 space-y-3">
                         <div className="flex items-center gap-3">
                            <h5 className="text-xl font-black font-headline uppercase tracking-tight group-hover/item:text-primary transition-colors">{item.activity}</h5>
                            {item.transport && (
                              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/5 border border-primary/10 text-[9px] font-black text-primary uppercase tracking-widest">
                                {getTransportIcon(item.transport)}
                                {item.transport}
                              </div>
                            )}
                         </div>
                         <p className="text-muted-foreground text-sm font-medium leading-relaxed max-w-xl">
                            {item.details}
                         </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Decorative Background */}
          <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Rentals
// ─────────────────────────────────────────────────────────────────────────────
export function RentalsSection({ rentals, onViewDetails }: { rentals: any[]; onViewDetails?: (place: any) => void }) {
  const [filter, setFilter] = useState('All');

  if (!rentals || rentals.length === 0) return null;

  const categories = ['All', 'Bike', 'Scooter', 'Cab', 'Self Drive', 'Adventure Gear'];
  const filteredRentals = filter === 'All' ? rentals : rentals.filter(r => r.type === filter);

  return (
    <div className="space-y-10 mt-20 relative scroll-mt-28">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10">
        <div className="space-y-4 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-primary/20">
            <Zap className="w-4 h-4" /> Mobility & Execution
          </div>
          <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
            Rentals & <span className="text-primary">Transport</span>
          </h3>
          <p className="text-muted-foreground font-medium text-lg leading-relaxed">
            Verified local services to help you navigate with total freedom.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 lg:justify-end">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-5 py-2 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all duration-300 ${
                filter === cat 
                ? "bg-primary text-white border-primary shadow-lg" 
                : "bg-muted/50 text-muted-foreground border-border hover:border-primary/50"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <PremiumCarousel>
        {filteredRentals.map((rental, idx) => (
          <div 
            key={idx} 
            onClick={() => onViewDetails?.(rental)}
            className="group relative flex-none w-[300px] sm:w-[350px] bg-card border border-border/50 rounded-[3rem] overflow-hidden transition-all duration-500 hover:shadow-2xl shadow-xl shadow-black/5 flex flex-col h-full cursor-pointer"
          >
            <div className="h-44 relative overflow-hidden bg-gradient-to-br from-slate-800 via-violet-950 to-slate-900">
              {safeImageResolver(rental.image, `${rental.name} ${rental.type}`) && (
                <img
                  src={safeImageResolver(rental.image, `${rental.name} ${rental.type}`)}
                  alt={rental.name}
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent opacity-60" />
              <div className="absolute top-4 left-4">
                 <div className="bg-white/10 backdrop-blur-md border border-white/20 text-white px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest">
                   {rental.type}
                 </div>
              </div>
              <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between">
                 <div className="flex items-center gap-1.5 text-white/90">
                    <MapPin className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-black uppercase tracking-widest">{rental.location || 'Local'}</span>
                 </div>
                 {typeof rental.rating === "number" && rental.rating > 0 && (
                   <div className="flex items-center gap-1 bg-emerald-500 text-white px-2 py-0.5 rounded-lg text-[9px] font-black">
                      <Star className="w-3 h-3 fill-current" /> {rental.rating.toFixed(1)}
                   </div>
                 )}
              </div>
            </div>

            <div className="p-8 space-y-4 flex-1 flex flex-col">
              <div className="flex-1">
                <h4 className="font-black font-headline uppercase text-xl leading-none group-hover:text-primary transition-colors mb-2">{rental.name}</h4>
                <p className="text-xs text-muted-foreground font-medium line-clamp-2">{rental.bestFor || 'Best for local exploration and scenic routes.'}</p>
              </div>
              
              <div className="pt-6 border-t border-border/50 flex items-center justify-between">
                <div>
                  <div className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1">Starting from</div>
                  <div className="text-primary font-black text-xl leading-none">{rental.cost}</div>
                </div>
                <Button className="rounded-full font-black uppercase tracking-widest text-[9px] h-9 px-6 bg-primary hover:bg-primary/90 text-white">
                  Book Now
                </Button>
              </div>
            </div>
          </div>
        ))}
      </PremiumCarousel>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Beyond The Horizon (Nearby & Similar)
// ─────────────────────────────────────────────────────────────────────────────
function DestinationCard({ data, onClick }: { data: any, onClick: () => void }) {
  return (
    <div 
      onClick={onClick}
      className="group relative flex-none w-[300px] sm:w-[380px] bg-card border border-border/50 rounded-[3.5rem] overflow-hidden transition-all duration-700 hover:shadow-2xl shadow-xl shadow-black/5 flex flex-col h-full cursor-pointer"
    >
      <div className="h-56 relative overflow-hidden bg-gradient-to-br from-slate-800 via-violet-950 to-slate-900">
        {safeImageResolver(data.image, data.imageQuery || data.name) && (
          <img
            src={safeImageResolver(data.image, data.imageQuery || data.name)}
            alt={data.name}
            className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        
        {/* Category Tag */}
        <div className="absolute top-6 left-6">
           <div className="bg-white/10 backdrop-blur-md border border-white/20 text-white px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest">
             {data.category || 'Discovery'}
           </div>
        </div>

        {/* Distance / Time Overlay */}
        {data.roadDistance && (
          <div className="absolute bottom-6 left-6 flex items-center gap-4">
             <div className="flex items-center gap-1.5 text-white/90 bg-black/20 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10">
                <MapPin className="w-3.5 h-3.5" />
                <span className="text-[10px] font-black uppercase tracking-widest">{data.roadDistance}</span>
             </div>
           {data.driveTime && (
                <div className="flex items-center gap-1.5 text-white/90 bg-black/20 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10">
                   <Clock className="w-3.5 h-3.5" />
                   <span className="text-[10px] font-black uppercase tracking-widest">{data.driveTime}</span>
                </div>
             )}
          </div>
        )}
      </div>

      <div className="p-8 space-y-6 flex-1 flex flex-col">
        <div>
           <div className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mb-2">{data.state || 'EXPLORE'}</div>
           <h4 className="font-black font-headline uppercase text-2xl leading-none group-hover:text-primary transition-colors">{data.name}</h4>
        </div>

        {/* Vibe Tags */}
        <div className="flex flex-wrap gap-2">
           {data.vibeTags?.slice(0, 2).map((tag: string, i: number) => (
             <span key={i} className="text-[9px] font-bold text-muted-foreground bg-muted px-3 py-1 rounded-full border border-border/50">
               {tag}
             </span>
           ))}
        </div>

        <div className="pt-6 border-t border-border/50 flex items-center justify-between mt-auto">
           <div className="text-[9px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
              Best in {data.bestSeason || 'Spring'}
           </div>
           <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-lg shadow-primary/10">
              <ArrowRight className="w-5 h-5" />
           </div>
        </div>
      </div>
    </div>
  );
}

export function BeyondTheHorizon({ 
  nearby, 
  similar,
  destination 
}: { 
  nearby: any[]; 
  similar: any[];
  destination: string 
}) {
  const router = useRouter();

  const handleNavigate = (name: string) => {
    router.push(getDestinationUrl(name));
  };

  return (
    <div className="space-y-20 mt-20 relative">
      {/* Nearby Destinations */}
      {nearby && nearby.length > 0 && (
        <div className="space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-primary/20">
                <MapPin className="w-4 h-4" /> Road Trip Worthy
              </div>
              <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
                Nearby <span className="text-primary">Explorations</span>
              </h3>
              <p className="text-muted-foreground font-medium text-lg leading-relaxed">
                Continue your journey to these stunning locations just a short drive from {destination}.
              </p>
            </div>
          </div>

          <PremiumCarousel>
            {nearby.map((place, idx) => (
              <DestinationCard key={idx} data={place} onClick={() => handleNavigate(place.name)} />
            ))}
          </PremiumCarousel>
        </div>
      )}

      {/* Similar Vibes */}
      {similar && similar.length > 0 && (
        <div className="space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10">
            <div className="space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-500/10 text-indigo-500 rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-indigo-500/20">
                <Compass className="w-4 h-4" /> Intelligent Matches
              </div>
              <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
                Similar <span className="text-primary">Vibes</span>
              </h3>
              <p className="text-muted-foreground font-medium text-lg leading-relaxed">
                If you loved {destination}, these destinations around the world share the same travel soul.
              </p>
            </div>
          </div>

          <PremiumCarousel>
            {similar.map((place, idx) => (
              <DestinationCard key={idx} data={place} onClick={() => handleNavigate(place.name)} />
            ))}
          </PremiumCarousel>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Travel Preparation System
// ─────────────────────────────────────────────────────────────────────────────
export function TravelPreparation({ 
  tips, 
  packing, 
  alerts,
  destination 
}: { 
  tips: any[]; 
  packing: any[]; 
  alerts: any[];
  destination: string 
}) {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const saved = localStorage.getItem(`packing-${destination}`);
    if (saved) setCheckedItems(JSON.parse(saved));
  }, [destination]);

  const toggleItem = (itemName: string) => {
    const newChecked = { ...checkedItems, [itemName]: !checkedItems[itemName] };
    setCheckedItems(newChecked);
    localStorage.setItem(`packing-${destination}`, JSON.stringify(newChecked));
  };

  const totalItems = (packing || []).reduce((acc, cat) => acc + (cat?.items?.length || 0), 0);
  const checkedCount = Object.values(checkedItems).filter(Boolean).length;
  const progress = totalItems > 0 ? (checkedCount / totalItems) * 100 : 0;

  return (
    <div className="space-y-20 mt-20 relative">
      {/* Header */}
      <div className="flex flex-col items-center text-center space-y-4 mb-16">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-500 rounded-full text-[10px] font-black uppercase tracking-[0.2em] border border-emerald-500/20">
          <ShieldCheck className="w-4 h-4" /> Destination Mastery
        </div>
        <h3 className="text-4xl md:text-6xl font-black font-headline uppercase tracking-tighter leading-[0.92]">
          Ready for <span className="text-primary">Execution</span>
        </h3>
        <p className="text-muted-foreground max-w-2xl font-medium text-lg leading-relaxed">
          Everything you need to know and pack to navigate {destination} like a local pro.
        </p>
      </div>

      {/* Safety Alerts Grid */}
      {alerts && alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {alerts.map((alert, i) => (
            <div key={i} className={`p-6 rounded-[2.5rem] border flex items-start gap-4 transition-all hover:scale-[1.02] ${
              alert.severity === 'High' ? "bg-red-500/5 border-red-500/20" : 
              alert.severity === 'Medium' ? "bg-orange-500/5 border-orange-500/20" : 
              "bg-blue-500/5 border-blue-500/20"
            }`}>
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                alert.severity === 'High' ? "bg-red-500/10 text-red-500" : 
                alert.severity === 'Medium' ? "bg-orange-500/10 text-orange-500" : 
                "bg-blue-500/10 text-blue-500"
              }`}>
                {alert.type === 'Weather' ? <Snowflake className="w-5 h-5" /> : 
                 alert.type === 'Altitude' ? <Activity className="w-5 h-5" /> : 
                 alert.type === 'Transit' ? <Navigation className="w-5 h-5" /> : 
                 <ShieldAlert className="w-5 h-5" />}
              </div>
              <div>
                <div className="text-[9px] font-black uppercase tracking-widest mb-1 opacity-70">{alert.type} Warning</div>
                <p className="text-sm font-bold leading-snug">{alert.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Packing Checklist */}
        <div className="lg:col-span-7 space-y-8 bg-card border border-border/50 rounded-[3.5rem] p-8 md:p-12 shadow-2xl shadow-black/5">
           <div className="flex items-center justify-between gap-6 flex-wrap">
              <div className="flex items-center gap-4">
                 <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                    <Briefcase className="w-6 h-6" />
                 </div>
                 <h4 className="text-2xl font-black font-headline uppercase">Packing Checklist</h4>
              </div>
              <div className="flex flex-col items-end">
                 <div className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">{Math.round(progress)}% Ready</div>
                 <div className="w-32 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary transition-all duration-1000" style={{ width: `${progress}%` }} />
                 </div>
              </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-10 mt-10">
              {packing?.map((cat, i) => (
                <div key={i} className="space-y-4">
                   <h5 className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary" /> {cat?.category || 'General'}
                   </h5>
                   <div className="space-y-3">
                      {cat?.items?.map((item: any, j: number) => (
                        <button
                          key={j}
                          onClick={() => toggleItem(item.name)}
                          className="flex items-start gap-3 w-full text-left group"
                        >
                          <div className={`mt-0.5 w-5 h-5 rounded-md border transition-all flex items-center justify-center shrink-0 ${
                            checkedItems[item.name] 
                            ? "bg-primary border-primary text-white" 
                            : "bg-muted/50 border-border group-hover:border-primary/50"
                          }`}>
                            {checkedItems[item.name] && <Check className="w-3.5 h-3.5 stroke-[4]" />}
                          </div>
                          <div className="flex-1 min-w-0">
                             <div className={`text-sm font-bold transition-all ${checkedItems[item.name] ? "text-muted-foreground line-through opacity-50" : "text-foreground"}`}>
                                {item.name}
                             </div>
                             {item.priority === 'Essential' && !checkedItems[item.name] && (
                               <span className="text-[8px] font-black text-red-500 uppercase tracking-widest">Crucial</span>
                             )}
                          </div>
                        </button>
                      ))}
                   </div>
                </div>
              ))}
           </div>
        </div>

        {/* Pro Travel Tips */}
        <div className="lg:col-span-5 space-y-8">
           {tips?.map((group, i) => {
              const catName = group?.category || 'General';
              return (
              <div key={i} className="bg-muted/30 border border-border/50 rounded-[2.5rem] p-8 hover:bg-muted/50 transition-colors group">
                 <div className="flex items-center gap-4 mb-6">
                    <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                       {catName.includes('Transport') ? <Navigation className="w-5 h-5" /> : 
                        catName.includes('ATM') || catName.includes('Cash') ? <Wallet className="w-5 h-5" /> : 
                        catName.includes('Safety') ? <ShieldCheck className="w-5 h-5" /> : 
                        <Info className="w-5 h-5" />}
                    </div>
                    <h5 className="font-black font-headline uppercase text-lg group-hover:text-primary transition-colors">{catName}</h5>
                 </div>
                 <div className="space-y-4">
                    {group?.tips?.map((tip: string, j: number) => (
                       <div key={j} className="flex items-start gap-3 text-sm text-muted-foreground font-medium">
                          <div className="w-1 h-1 rounded-full bg-primary mt-2 shrink-0" />
                          <p className="leading-relaxed">{tip}</p>
                       </div>
                    ))}
                 </div>
              </div>
              );
           })}

           {/* Emergency Quick Action */}
           <div className="bg-primary text-white p-8 rounded-[2.5rem] shadow-2xl shadow-primary/20 flex items-center justify-between group cursor-pointer overflow-hidden relative">
              <div className="relative z-10">
                 <h5 className="text-xl font-black font-headline uppercase leading-none mb-1">Need Urgent Help?</h5>
                 <p className="text-white/70 text-xs font-bold uppercase tracking-widest">Local Emergency Services</p>
              </div>
              <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center relative z-10 group-hover:scale-110 transition-transform">
                 <PhoneCall className="w-6 h-6" />
              </div>
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />
           </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Legacy Components
// ─────────────────────────────────────────────────────────────────────────────
export function TravelTips({ tips }: { tips: string[] }) { return null; }
export function PackingGuide({ items }: { items: string[] }) { return null; }

/* ─────────────────────────────────────────────────────────────────────────────
   NEW DISTRICT & APPLE MAPS STYLED SECTIONS FOR 20 DYNAMIC COMPONENTS
───────────────────────────────────────────────────────────────────────────── */

export function HiddenGemsSection({ items = [] }: { items?: any[] }) {
  if (!items || items.length === 0) return null;

  return (
    <div id="hidden-gems" className="space-y-8 pt-8 border-t border-border/40 scroll-mt-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[10px] font-black uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5" /> Off The Beaten Track
          </div>
          <h3 className="text-3xl md:text-4xl font-black font-headline uppercase tracking-tight text-foreground">
            Local Hidden Gems
          </h3>
        </div>
        <p className="text-xs md:text-sm text-muted-foreground font-medium max-w-md">
          Secret spots, serene viewpoints, and lesser-known treasures recommended by local guides.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {items.map((gem, i) => (
          <div
            key={i}
            className="group relative bg-card border border-border/50 rounded-[2.5rem] p-6 shadow-xl hover:shadow-2xl hover:border-purple-500/30 transition-all duration-500 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-purple-500/10 text-purple-600 text-[10px] font-black uppercase tracking-wider">
                  Hidden Gem
                </span>
                <div className="flex items-center gap-1 text-amber-500 text-xs font-black">
                  <Star className="w-3.5 h-3.5 fill-current" /> {gem.rating || 4.9}
                </div>
              </div>
              <h4 className="text-xl font-black uppercase font-headline tracking-tight group-hover:text-primary transition-colors">
                {gem.name}
              </h4>
              <p className="text-xs text-muted-foreground font-medium leading-relaxed line-clamp-3">
                {gem.description}
              </p>
            </div>
            {gem.bestTime && (
              <div className="pt-3 border-t border-border/40 text-[10px] font-bold text-muted-foreground flex items-center justify-between">
                <span>Best Visit Time:</span>
                <span className="text-foreground">{gem.bestTime}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LocalFoodSection({ items = [] }: { items?: any[] }) {
  if (!items || items.length === 0) return null;

  return (
    <div id="food-cafes" className="space-y-8 pt-8 border-t border-border/40 scroll-mt-20">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-[0.2em]">
          <Utensils className="w-3.5 h-3.5" /> Regional Culinary Specialties
        </div>
        <h3 className="text-3xl md:text-4xl font-black font-headline uppercase tracking-tight text-foreground">
          Must-Try Local Food & Signature Dishes
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((food, i) => (
          <div
            key={i}
            className="p-6 bg-card border border-border/50 rounded-[2.5rem] shadow-xl hover:shadow-2xl transition-all space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-black uppercase">
                {food.dishType || "Local Dish"}
              </span>
              {food.price && <span className="text-xs font-black text-emerald-600">{food.price}</span>}
            </div>
            <h4 className="text-lg font-black uppercase font-headline tracking-tight">{food.name}</h4>
            <p className="text-xs text-muted-foreground font-medium leading-relaxed">{food.description}</p>
            {food.topSpot && (
              <div className="pt-2 text-[10px] font-bold text-muted-foreground">
                <span className="text-primary font-black">Best Place to Try:</span> {food.topSpot}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CafesNightlifeSection({ cafes = [], nightlife = [] }: { cafes?: any[]; nightlife?: any[] }) {
  if ((!cafes || cafes.length === 0) && (!nightlife || nightlife.length === 0)) return null;

  return (
    <div id="nightlife" className="space-y-8 pt-8 border-t border-border/40 scroll-mt-20">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Cafes */}
        {cafes && cafes.length > 0 && (
          <div className="space-y-4">
            <h4 className="text-2xl font-black uppercase font-headline flex items-center gap-2">
              <Coffee className="w-5 h-5 text-amber-500" /> Artisanal Cafes & Bakeries
            </h4>
            <div className="space-y-3">
              {cafes.map((cafe, i) => (
                <div key={i} className="p-4 bg-card border border-border/40 rounded-2xl flex items-center justify-between gap-4">
                  <div>
                    <h5 className="font-bold text-sm text-foreground">{cafe.name}</h5>
                    <p className="text-[11px] text-muted-foreground">{cafe.vibe} • {cafe.priceRange}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-black shrink-0">
                    ★ {cafe.rating || 4.8}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Nightlife */}
        {nightlife && nightlife.length > 0 && (
          <div className="space-y-4">
            <h4 className="text-2xl font-black uppercase font-headline flex items-center gap-2">
              <Moon className="w-5 h-5 text-indigo-500" /> Nightlife & Evening Venues
            </h4>
            <div className="space-y-3">
              {nightlife.map((club, i) => (
                <div key={i} className="p-4 bg-card border border-border/40 rounded-2xl flex items-center justify-between gap-4">
                  <div>
                    <h5 className="font-bold text-sm text-foreground">{club.name}</h5>
                    <p className="text-[11px] text-muted-foreground">{club.type} • {club.timing}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 text-[10px] font-black shrink-0">
                    ★ {club.rating || 4.7}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export function LocalTransportSection({ items = [] }: { items?: any[] }) {
  if (!items || items.length === 0) return null;

  return (
    <div id="transport" className="space-y-6 pt-8 border-t border-border/40 scroll-mt-20">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 text-sky-600 text-[10px] font-black uppercase tracking-[0.2em]">
          <Navigation className="w-3.5 h-3.5" /> Local Mobility & Transit Guide
        </div>
        <h3 className="text-3xl font-black font-headline uppercase tracking-tight">
          Getting Around & Local Transport
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {items.map((t, i) => (
          <div key={i} className="p-5 bg-card border border-border/40 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-sm uppercase text-foreground">{t.mode}</span>
              <span className="text-xs font-bold text-primary">{t.estimatedCost}</span>
            </div>
            <p className="text-xs text-muted-foreground font-medium">{t.tip}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
