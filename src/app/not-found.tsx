"use client";

import Link from "next/link";
import { Compass, Home, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground p-6 text-center">
      <div className="max-w-md w-full rounded-[2.5rem] bg-card border border-border/60 shadow-2xl shadow-primary/5 p-8 md:p-10 space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto text-primary">
          <Compass className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-primary">
            Error 404
          </p>
          <h1 className="text-3xl font-extrabold font-headline tracking-tight">
            Destination Not Found
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            We couldn&apos;t locate that destination or page. Try searching for a valid city, hill station, or heritage site from home, or plan a custom route in AI Chat.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          <Link href="/">
            <Button className="w-full sm:w-auto rounded-full gap-2 font-semibold px-6">
              <Home className="w-4 h-4" />
              Explore Destinations
            </Button>
          </Link>
          <Link href="/chat">
            <Button variant="outline" className="w-full sm:w-auto rounded-full gap-2 font-semibold px-6">
              <MessageSquare className="w-4 h-4" />
              AI Trip Planner
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
