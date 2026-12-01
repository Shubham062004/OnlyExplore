"use client";

import { useEffect, useState } from "react";
import {
  CloudRain,
  CheckSquare,
  CircleDollarSign,
  CalendarDays,
  Download,
  Share2,
  Bed,
  Utensils,
  Info,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Save,
  Check,
  ShieldAlert,
  Compass,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatCurrencyDisplay } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { safeImageResolver } from "@/lib/imageUtils";

const TravelMap = dynamic(
  () => import("@/components/TravelMap").then((mod) => mod.TravelMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[380px] w-full rounded-2xl bg-muted/30 border border-border animate-pulse flex items-center justify-center text-xs text-muted-foreground">
        Loading interactive map pins...
      </div>
    ),
  }
);

interface ActivityItem {
  id?: string;
  time?: string;
  name: string;
  description?: string;
}

interface DayPlan {
  day: number | string;
  theme?: string;
  title?: string;
  activities: ActivityItem[];
  morning?: ActivityItem[];
  afternoon?: ActivityItem[];
  evening?: ActivityItem[];
  vibe?: string;
  cost?: number | string;
  travelTips?: string;
}

function normalizeDayActivities(dayObj: any): ActivityItem[] {
  if (Array.isArray(dayObj?.activities) && dayObj.activities.length > 0) {
    return dayObj.activities;
  }
  const combined: ActivityItem[] = [];
  if (Array.isArray(dayObj?.morning)) {
    for (const a of dayObj.morning) {
      if (a?.name) combined.push({ ...a, time: a.time || "Morning" });
    }
  }
  if (Array.isArray(dayObj?.afternoon)) {
    for (const a of dayObj.afternoon) {
      if (a?.name) combined.push({ ...a, time: a.time || "Afternoon" });
    }
  }
  if (Array.isArray(dayObj?.evening)) {
    for (const a of dayObj.evening) {
      if (a?.name) combined.push({ ...a, time: a.time || "Evening" });
    }
  }
  return combined;
}

function normalizeItineraryState(raw: any) {
  if (!raw) return raw;
  const rawDays = Array.isArray(raw.days)
    ? raw.days
    : Array.isArray(raw.itinerary)
      ? raw.itinerary
      : [];
  const normalizedDays = rawDays.map((d: any) => ({
    ...d,
    activities: normalizeDayActivities(d),
  }));
  return {
    ...raw,
    days: normalizedDays,
  };
}

export function ItineraryDashboard({
  itinerary: initialItinerary,
  onRequestEdit,
}: {
  itinerary: any;
  onRequestEdit?: (req: string) => void;
}) {
  const [itinerary, setItinerary] = useState<any>(() =>
    normalizeItineraryState(initialItinerary)
  );
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [newActivityText, setNewActivityText] = useState<Record<number, string>>({});
  const [rainMode, setRainMode] = useState(false);
  const { toast } = useToast();

  // Keep dashboard synchronized when chat refinement or version restoration changes props
  useEffect(() => {
    setItinerary(normalizeItineraryState(initialItinerary));
    setRainMode(false);
  }, [initialItinerary]);

  const toggleCheck = (item: string) => {
    setCheckedItems((prev) => ({ ...prev, [item]: !prev[item] }));
  };

  const handleDownloadPdf = async () => {
    try {
      const res = await fetch("/api/export-trip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itinerary }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `OnlyExplore_${itinerary.destination || "Trip"}_Itinerary.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } else {
        window.print();
      }
    } catch {
      window.print();
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `Trip to ${itinerary.destination}`,
        url: window.location.href,
      });
    } else {
      navigator.clipboard?.writeText(window.location.href);
      toast({
        title: "Link Copied",
        description: "Shareable trip URL copied to clipboard!",
      });
    }
  };

  const handlePresetRequest = (presetName: string) => {
    const prompt = `Adapt this itinerary for a ${presetName} style trip to ${itinerary.destination}.`;
    onRequestEdit?.(prompt);
  };

  const moveActivity = (dayIndex: number, actIndex: number, direction: "up" | "down") => {
    const updatedDays = [...(itinerary.days || [])];
    const day = { ...updatedDays[dayIndex] };
    const acts = [...(day.activities || [])];
    const targetIndex = direction === "up" ? actIndex - 1 : actIndex + 1;
    if (targetIndex < 0 || targetIndex >= acts.length) return;

    const temp = acts[actIndex];
    acts[actIndex] = acts[targetIndex];
    acts[targetIndex] = temp;
    day.activities = acts;
    updatedDays[dayIndex] = day;

    setItinerary({ ...itinerary, days: updatedDays });
  };

  const deleteActivity = (dayIndex: number, actIndex: number) => {
    const updatedDays = [...(itinerary.days || [])];
    const day = { ...updatedDays[dayIndex] };
    const acts = [...(day.activities || [])];
    acts.splice(actIndex, 1);
    day.activities = acts;
    updatedDays[dayIndex] = day;

    setItinerary({ ...itinerary, days: updatedDays });
    toast({ title: "Activity Removed", description: "Updated day schedule." });
  };

  const addActivity = (dayIndex: number) => {
    const text = newActivityText[dayIndex]?.trim();
    if (!text) return;

    const updatedDays = [...(itinerary.days || [])];
    const day = { ...updatedDays[dayIndex] };
    const acts = [...(day.activities || [])];
    acts.push({
      time: "Custom",
      name: text,
      description: "Custom activity added to schedule",
    });
    day.activities = acts;
    updatedDays[dayIndex] = day;

    setItinerary({ ...itinerary, days: updatedDays });
    setNewActivityText((prev) => ({ ...prev, [dayIndex]: "" }));
    toast({
      title: "Activity Added",
      description: `Added "${text}" to Day ${day.day || dayIndex + 1}.`,
    });
  };

  const handleSaveItinerary = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: itinerary.destination,
          title: `Trip to ${itinerary.destination}`,
          status: "Planning",
          budget:
            typeof itinerary.budget === "number"
              ? itinerary.budget
              : itinerary.totalCost || undefined,
          itinerary: itinerary.days,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Could not save trip");
      }
      setSavedSuccess(true);
      toast({
        title: "Trip Saved!",
        description: "Access your itinerary anytime from My Trips.",
      });
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: err.message || "Please sign in or try again to save your trip.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const toggleRainMode = () => {
    const nextState = !rainMode;
    setRainMode(nextState);
    if (nextState && onRequestEdit) {
      onRequestEdit(
        `Update this ${itinerary.destination} itinerary with rain-friendly indoor alternatives and sheltered cultural spots.`
      );
    }
  };

  const daysList: DayPlan[] = itinerary?.days || [];
  const heroSrc = safeImageResolver(
    itinerary?.heroImage || itinerary?.images?.hero,
    itinerary?.destination
  );
  const budgetData = itinerary?.budgetBreakdown || {};
  const budgetEntries = [
    { label: "Travel / Flights", val: budgetData.flights },
    { label: "Hotels & Stay", val: budgetData.hotels },
    { label: "Food & Dining", val: budgetData.food },
    { label: "Activities", val: budgetData.activities },
    { label: "Local Transit", val: budgetData.transport },
    { label: "Estimated Total", val: budgetData.total ?? itinerary?.totalCost ?? itinerary?.budget },
  ].filter((b) => b.val !== undefined && b.val !== null && b.val !== "");

  const checklistItems: string[] = Array.from(
    new Set([
      ...(Array.isArray(itinerary?.packingChecklist) ? itinerary.packingChecklist : []),
      ...(Array.isArray(itinerary?.travelEssentials) ? itinerary.travelEssentials : []),
    ])
  );

  return (
    <div className="space-y-6 md:space-y-8 bg-card p-4 sm:p-6 rounded-[2.5rem] border border-border/60 shadow-2xl">
      {/* Hero Header Section */}
      <div className="relative w-full h-56 md:h-72 rounded-[2rem] overflow-hidden shadow-lg border border-border/50 bg-gradient-to-br from-slate-900 via-violet-950 to-indigo-950">
        {heroSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroSrc}
            alt={itinerary.destination}
            className="w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
        <div className="absolute bottom-6 left-6 md:bottom-8 md:left-8 text-white space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-wider text-white">
            <Sparkles className="w-3.5 h-3.5 text-primary" /> Interactive AI Travel Workspace
          </div>
          <h1 className="text-3xl md:text-5xl font-headline font-black uppercase tracking-tight drop-shadow-md">
            {itinerary.destination}
          </h1>
          <div className="flex flex-wrap gap-3 text-xs md:text-sm font-bold opacity-90">
            <span className="flex items-center gap-1">
              <CalendarDays className="w-4 h-4 text-primary" />{" "}
              {itinerary.duration || daysList.length || 3} Days
            </span>
            {itinerary.budget && (
              <span className="flex items-center gap-1">
                <CircleDollarSign className="w-4 h-4 text-emerald-400" />{" "}
                {formatCurrencyDisplay(itinerary.budget)} Estimated Budget
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Preset Action Buttons & Top Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-muted/30 rounded-2xl border border-border/40">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-hide">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mr-1 shrink-0">
            Style Presets:
          </span>
          {["Luxury", "Budget", "Family", "Adventure", "Relaxed"].map((preset) => (
            <button
              key={preset}
              onClick={() => handlePresetRequest(preset)}
              className="px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-background border border-border/50 hover:border-primary/50 hover:text-primary transition-all shrink-0"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant={rainMode ? "default" : "outline"}
            onClick={toggleRainMode}
            className={`rounded-xl text-[10px] font-black uppercase transition-all ${
              rainMode
                ? "bg-sky-600 text-white shadow-lg shadow-sky-500/20"
                : "text-sky-600 border-sky-300 hover:bg-sky-50"
            }`}
          >
            <CloudRain className="w-3.5 h-3.5 mr-1" />{" "}
            {rainMode ? "Rain Backup Requested" : "Rain Backup Plan"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleSaveItinerary}
            disabled={isSaving}
            className="rounded-xl text-[10px] font-black uppercase"
          >
            {savedSuccess ? (
              <Check className="w-3.5 h-3.5 mr-1 text-emerald-500" />
            ) : (
              <Save className="w-3.5 h-3.5 mr-1" />
            )}
            {savedSuccess ? "Saved" : "Save Trip"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleShare}
            className="rounded-xl text-[10px] font-black uppercase"
          >
            <Share2 className="w-3.5 h-3.5 mr-1" /> Share
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={handleDownloadPdf}
            className="rounded-xl text-[10px] font-black uppercase"
          >
            <Download className="w-3.5 h-3.5 mr-1" /> PDF Export
          </Button>
        </div>
      </div>

      {/* Rain Mode Notice */}
      {rainMode && (
        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <CloudRain className="w-5 h-5" />
            </div>
            <div>
              <h5 className="font-bold text-xs text-sky-950 uppercase">
                Indoor & Rain Backup Requested
              </h5>
              <p className="text-[11px] text-sky-700">
                Adapting outdoor activities in {itinerary.destination} for rainy weather conditions.
              </p>
            </div>
          </div>
          <button
            onClick={() => setRainMode(false)}
            className="text-[10px] font-black uppercase text-sky-700 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Collapsible Sections Accordion */}
      <Accordion
        type="multiple"
        defaultValue={["overview", "day-0", "day-1", "day-2", "budget", "stays", "tips"]}
        className="w-full space-y-4"
      >
        {/* Overview Section */}
        <AccordionItem
          value="overview"
          className="border border-border/50 rounded-2xl bg-card overflow-hidden px-4"
        >
          <AccordionTrigger className="hover:no-underline font-headline font-black uppercase text-base tracking-tight">
            <div className="flex items-center gap-2">
              <Info className="w-5 h-5 text-primary" /> Trip Overview & Notes
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-4 text-xs text-muted-foreground font-medium pt-2">
            <p className="leading-relaxed text-foreground">
              {itinerary.notes ||
                itinerary.summary ||
                itinerary.overview ||
                `Day-by-day travel workspace for ${itinerary.destination}.`}
            </p>
            {itinerary.tripOverview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-muted/30 p-4 rounded-xl border border-border/30 text-foreground">
                <div>
                  <span className="text-[9px] font-black text-muted-foreground uppercase block">
                    Best Season
                  </span>
                  <span className="font-bold">
                    {itinerary.tripOverview.bestTime || "Check weather"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted-foreground uppercase block">
                    Currency
                  </span>
                  <span className="font-bold">
                    {itinerary.tripOverview.currency || "INR (₹)"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted-foreground uppercase block">
                    Language
                  </span>
                  <span className="font-bold">
                    {itinerary.tripOverview.language || "Local & English"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-black text-muted-foreground uppercase block">
                    Typical Climate
                  </span>
                  <span className="font-bold">
                    {itinerary.tripOverview.averageTemperature || `${itinerary.duration || daysList.length} Days`}
                  </span>
                </div>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* Day-Wise Itinerary Accordion Items */}
        {daysList.map((dayObj, dayIdx) => (
          <AccordionItem
            key={`day-${dayIdx}-${dayObj.day}`}
            value={`day-${dayIdx}`}
            className="border border-border/50 rounded-2xl bg-card overflow-hidden px-4"
          >
            <AccordionTrigger className="hover:no-underline font-headline font-black uppercase text-base tracking-tight">
              <div className="flex items-center gap-2 text-left">
                <CalendarDays className="w-5 h-5 text-primary shrink-0" />
                <span>
                  Day {dayObj.day || dayIdx + 1}: {dayObj.theme || dayObj.title || "Exploration"}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="space-y-4 pt-2">
              <div className="space-y-2.5">
                {dayObj.activities?.length > 0 ? (
                  dayObj.activities.map((act, actIdx) => (
                    <div
                      key={actIdx}
                      className="p-3.5 bg-muted/40 rounded-xl border border-border/40 flex items-center justify-between gap-3 group"
                    >
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {act.time && (
                            <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-black uppercase">
                              {act.time}
                            </span>
                          )}
                          <h5 className="font-bold text-xs text-foreground">{act.name}</h5>
                        </div>
                        {act.description && (
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {act.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          onClick={() => moveActivity(dayIdx, actIdx, "up")}
                          disabled={actIdx === 0}
                          className="w-7 h-7 rounded-lg bg-background border border-border/40 hover:bg-muted flex items-center justify-center text-muted-foreground disabled:opacity-30"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveActivity(dayIdx, actIdx, "down")}
                          disabled={actIdx === dayObj.activities.length - 1}
                          className="w-7 h-7 rounded-lg bg-background border border-border/40 hover:bg-muted flex items-center justify-center text-muted-foreground disabled:opacity-30"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteActivity(dayIdx, actIdx)}
                          className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center"
                          title="Delete Activity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    No scheduled items for this day yet. Add a custom stop below.
                  </p>
                )}
              </div>

              {dayObj.travelTips && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 flex items-start gap-2">
                  <Compass className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{dayObj.travelTips}</span>
                </div>
              )}

              {/* Add Activity Bar */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  placeholder={`Add new activity to Day ${dayObj.day || dayIdx + 1}...`}
                  value={newActivityText[dayIdx] || ""}
                  onChange={(e) =>
                    setNewActivityText({ ...newActivityText, [dayIdx]: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addActivity(dayIdx);
                  }}
                  className="flex-1 bg-muted/30 border border-border/40 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-primary"
                />
                <Button
                  size="sm"
                  onClick={() => addActivity(dayIdx)}
                  className="rounded-xl text-[10px] font-black uppercase px-3 h-8"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add
                </Button>
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}

        {/* Dynamic Budget Breakdown Accordion */}
        {budgetEntries.length > 0 && (
          <AccordionItem
            value="budget"
            className="border border-border/50 rounded-2xl bg-card overflow-hidden px-4"
          >
            <AccordionTrigger className="hover:no-underline font-headline font-black uppercase text-base tracking-tight">
              <div className="flex items-center gap-2">
                <CircleDollarSign className="w-5 h-5 text-emerald-500" /> Estimated Budget Breakdown
              </div>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {budgetEntries.map((item) => (
                  <div
                    key={item.label}
                    className="p-3 bg-muted/40 rounded-xl border border-border/30"
                  >
                    <span className="text-[9px] font-black text-muted-foreground uppercase">
                      {item.label}
                    </span>
                    <p className="font-bold text-sm text-foreground">
                      {typeof item.val === "number"
                        ? formatCurrencyDisplay(item.val)
                        : String(item.val)}
                    </p>
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
        )}

        {/* Stays & Dining Recommendations */}
        {((Array.isArray(itinerary?.hotels) && itinerary.hotels.length > 0) ||
          (Array.isArray(itinerary?.restaurants) && itinerary.restaurants.length > 0)) && (
          <AccordionItem
            value="stays"
            className="border border-border/50 rounded-2xl bg-card overflow-hidden px-4"
          >
            <AccordionTrigger className="hover:no-underline font-headline font-black uppercase text-base tracking-tight">
              <div className="flex items-center gap-2">
                <Bed className="w-5 h-5 text-violet-500" /> Suggested Stays & Local Food
              </div>
            </AccordionTrigger>
            <AccordionContent className="space-y-4 pt-2">
              {itinerary.hotels?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Bed className="w-3.5 h-3.5" /> Accommodation Options
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {itinerary.hotels.map((h: any, idx: number) => (
                      <div key={idx} className="p-3 bg-muted/30 rounded-xl border border-border/40 text-xs">
                        <div className="font-bold text-foreground">{h.name}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {[h.type, h.location].filter(Boolean).join(" • ")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {itinerary.restaurants?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5" /> Dining & Local Eateries
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {itinerary.restaurants.map((r: any, idx: number) => (
                      <div key={idx} className="p-3 bg-muted/30 rounded-xl border border-border/40 text-xs">
                        <div className="font-bold text-foreground">{r.name}</div>
                        {r.cuisine && (
                          <div className="text-[11px] text-muted-foreground mt-0.5">{r.cuisine}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </AccordionContent>
          </AccordionItem>
        )}

        {/* Tips, Packing & Safety Accordion */}
        <AccordionItem
          value="tips"
          className="border border-border/50 rounded-2xl bg-card overflow-hidden px-4"
        >
          <AccordionTrigger className="hover:no-underline font-headline font-black uppercase text-base tracking-tight">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-indigo-500" /> Packing, Safety & Emergency Info
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-4 pt-2">
            {Array.isArray(itinerary?.healthSafety) && itinerary.healthSafety.length > 0 && (
              <div className="space-y-1.5">
                {itinerary.healthSafety.map((note: string, i: number) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>{note}</span>
                  </div>
                ))}
              </div>
            )}

            {itinerary?.emergencyInfo && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 bg-muted/30 rounded-xl border border-border/40">
                  <span className="text-[9px] font-black uppercase text-muted-foreground block">
                    Emergency Helpline
                  </span>
                  <span className="font-bold">
                    {itinerary.emergencyInfo.emergencyNumber || "112 / 108"}
                  </span>
                </div>
                <div className="p-3 bg-muted/30 rounded-xl border border-border/40">
                  <span className="text-[9px] font-black uppercase text-muted-foreground block">
                    Medical / Hospital Reference
                  </span>
                  <span className="font-bold">
                    {itinerary.emergencyInfo.hospital || "Check Map Explorer"}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {(checklistItems.length > 0
                ? checklistItems
                : [
                    "Valid Photo ID / Passport & Booking Copies",
                    "Weather-appropriate layers & walking footwear",
                    "Personal first-aid essentials & power bank",
                  ]
              ).map((item, i) => (
                <div
                  key={i}
                  onClick={() => toggleCheck(item)}
                  className="flex items-center gap-2 p-2.5 bg-muted/30 rounded-xl border border-border/30 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={!!checkedItems[item]}
                    onChange={() => {}}
                    className="rounded text-primary focus:ring-primary"
                  />
                  <span
                    className={`text-xs font-medium ${
                      checkedItems[item] ? "line-through text-muted-foreground" : "text-foreground"
                    }`}
                  >
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      {/* Map Explorer Integration */}
      <div className="pt-4 border-t border-border/50">
        <TravelMap destination={itinerary.destination} />
      </div>
    </div>
  );
}
