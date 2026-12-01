import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import DestinationContent from "./DestinationContent";
import { DestinationSidebar } from "./DestinationSidebar";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { safeDecodeURIComponent } from "@/lib/destinationRegistry";
import type { Metadata } from "next";

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await resolveDestinationIdentity(slug);

  if (!resolved) {
    return {
      title: "Destination Not Found | OnlyExplore",
      description: "The requested travel destination could not be found on OnlyExplore.",
    };
  }

  const locationLabel = resolved.state && resolved.state !== resolved.name
    ? `${resolved.name}, ${resolved.state}`
    : `${resolved.name}, ${resolved.country}`;

  return {
    title: `Explore ${resolved.name} Travel Guide | OnlyExplore`,
    description: `Verified travel guide, real attractions, local essentials, and AI itinerary planning for ${locationLabel}.`,
    alternates: {
      canonical: `https://onlyexplore.me/destination/${resolved.slug}`,
    },
    openGraph: {
      title: `Explore ${resolved.name} Travel Guide`,
      description: `Discover verified places, stays, weather, and itineraries for ${locationLabel}.`,
      type: "website",
      url: `https://onlyexplore.me/destination/${resolved.slug}`,
    },
  };
}

export default async function DestinationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const resolved = await resolveDestinationIdentity(slug);

  if (!resolved) {
    notFound();
  }

  // Canonicalize slug casing, encoding, and aliases without causing infinite redirects
  const decodedRaw = safeDecodeURIComponent(slug).trim();
  if (slug !== resolved.slug || decodedRaw !== resolved.slug) {
    redirect(`/destination/${resolved.slug}`);
  }

  const session = await getServerSession(authOptions);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristDestination",
    name: resolved.name,
    description: `Verified travel guide and itinerary planner for ${resolved.name}, ${resolved.state}, ${resolved.country}.`,
    url: `https://onlyexplore.me/destination/${resolved.slug}`,
    geo: {
      "@type": "GeoCoordinates",
      latitude: resolved.coordinates.lat,
      longitude: resolved.coordinates.lng,
    },
  };

  return (
    <div className="flex w-full min-h-screen bg-background text-foreground overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DestinationSidebar />
      <div className="flex-1 flex flex-col relative h-screen overflow-y-auto w-full">
        <DestinationContent destination={resolved.name} session={session} />
        
        {/* Footer */}
        <footer className="mt-20 border-t py-12 bg-muted/30">
          <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center opacity-70">
            <div className="flex items-center gap-2 font-bold font-headline mb-4 md:mb-0">
               <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>
               OnlyExplore
            </div>
            <div className="flex gap-6 text-sm">
               <span>©2026 OnlyExplore. All rights reserved.</span>
               <div className="flex gap-4">
                 <span>Instagram</span>
                 <span>Twitter</span>
                 <span>Facebook</span>
               </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
