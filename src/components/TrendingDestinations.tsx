"use client";

import { DestinationCard } from "./DestinationCard";
import { Sparkles } from "lucide-react";

const regions = [
  {
    name: "North India",
    destinations: [
      { name: "New Delhi", image: "/assets/new-delhi.jpg" },
      { name: "Lucknow", image: "/assets/lucknow.jpg" },
      { name: "Amritsar", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Golden_Temple_Amritsar_Gurudwara_%28cropped%29.jpg/800px-Golden_Temple_Amritsar_Gurudwara_%28cropped%29.jpg" },
      { name: "Varanasi", image: "/assets/varanasi.jpg" },
      { name: "Shimla", image: "/assets/shimla.jpg" },
      { name: "Srinagar", image: "https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&q=80&w=800" },
      { name: "Chandigarh", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Open_Hand_monument%2C_Chandigarh.jpg/800px-Open_Hand_monument%2C_Chandigarh.jpg" },
      { name: "Dehradun", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Dehradun_view_from_maggi_point.jpg/800px-Dehradun_view_from_maggi_point.jpg" },
      { name: "Leh Ladakh", image: "/assets/leh-ladakh.jpg" },
      { name: "Kedarnath", image: "https://upload.wikimedia.org/wikipedia/commons/1/1a/Kedarnath_View1.jpg" },
    ],
  },
  {
    name: "South India",
    destinations: [
      { name: "Bengaluru", image: "/assets/bengaluru.jpg" },
      { name: "Chennai", image: "/assets/chennai.jpg" },
      { name: "Hyderabad", image: "/assets/hyderabad.jpg" },
      { name: "Kochi", image: "/assets/kochi.jpg" },
      { name: "Thiruvananthapuram", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Padmanabhaswamy_Temple_Thiruvananthapuram.jpg/800px-Padmanabhaswamy_Temple_Thiruvananthapuram.jpg" },
      { name: "Mysore", image: "/assets/mysore.jpg" },
      { name: "Visakhapatnam", image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800" },
      { name: "Pondicherry", image: "/assets/pondicherry.jpg" },
      { name: "Madurai", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Meenakshi_Amman_West_Tower.jpg/800px-Meenakshi_Amman_West_Tower.jpg" },
      { name: "Hampi", image: "/assets/hampi.jpg" },
    ],
  },
  {
    name: "West & Central India",
    destinations: [
      { name: "Mumbai", image: "/assets/mumbai.jpg" },
      { name: "Jaipur", image: "/assets/jaipur.jpg" },
      { name: "Ahmedabad", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Sabarmati_riverside.jpg/800px-Sabarmati_riverside.jpg" },
      { name: "Panaji", image: "https://upload.wikimedia.org/wikipedia/commons/d/d9/Panaji_City.JPG" },
      { name: "Goa", image: "/assets/goa.jpg" },
      { name: "Indore", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Indore_Rajwada01.jpg/800px-Indore_Rajwada01.jpg" },
      { name: "Pune", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Pune_West_skyline_-_March_2017.jpg/800px-Pune_West_skyline_-_March_2017.jpg" },
      { name: "Udaipur", image: "/assets/udaipur.jpg" },
      { name: "Raipur", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Sri_Ram_Mandir_raipur_.jpg/800px-Sri_Ram_Mandir_raipur_.jpg" },
      { name: "Bhopal", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Deewali_New_market.jpg/800px-Deewali_New_market.jpg" },
    ],
  },
  {
    name: "East & North East India",
    destinations: [
      { name: "Kolkata", image: "/assets/kolkata.jpg" },
      { name: "Bhubaneswar", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Muktesvar_Temple.jpg/800px-Muktesvar_Temple.jpg" },
      { name: "Guwahati", image: "https://upload.wikimedia.org/wikipedia/commons/b/bd/Chandrasekhar_Temple%2C_Umananda.jpg" },
      { name: "Darjeeling", image: "/assets/darjeeling.jpg" },
      { name: "Patna", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Patna_high_court1.jpg/800px-Patna_high_court1.jpg" },
      { name: "Ranchi", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Ranchi_Cityscape.jpg/800px-Ranchi_Cityscape.jpg" },
      { name: "Gangtok", image: "/assets/gangtok.jpg" },
      { name: "Shillong", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Elephant_Falls_II%2C_Shillong.jpg/800px-Elephant_Falls_II%2C_Shillong.jpg" },
      { name: "Imphal", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Imphal_At_Dusk.jpg/800px-Imphal_At_Dusk.jpg" },
      { name: "Kohima", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Kohima_skyline_from_Bara_Basti_%282024%29.jpg/800px-Kohima_skyline_from_Bara_Basti_%282024%29.jpg" },
      { name: "Agartala", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Ujjayanta_palace_Tripura_State_Museum_Agartala_India.jpg/800px-Ujjayanta_palace_Tripura_State_Museum_Agartala_India.jpg" },
      { name: "Itanagar", image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Donyi_Polo_Airport%2C_Itanagar.jpg/800px-Donyi_Polo_Airport%2C_Itanagar.jpg" },
    ],
  },
];

export function TrendingDestinations() {
  return (
    <div className="w-full mt-16 px-4 pb-8 border-b border-border/50">
      <div className="flex items-center gap-2 mb-8">
        <Sparkles className="w-6 h-6 text-accent" />
        <h2 className="text-3xl font-bold font-headline">Explore India</h2>
      </div>

      <div className="space-y-12">
        {regions.map((region) => (
          <div key={region.name} className="relative">
            <h3 className="text-xl font-semibold mb-4 text-muted-foreground ml-1">
              Top {region.name} Picks
            </h3>
            <div
              className="flex overflow-x-auto gap-4 sm:gap-6 pb-8 px-4 -mx-4 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden outline-none"
              tabIndex={-1}
            >
              {region.destinations.map((dest) => (
                <div key={dest.name} className="snap-start shrink-0 p-1 pt-4">
                  <DestinationCard name={dest.name} image={dest.image} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
