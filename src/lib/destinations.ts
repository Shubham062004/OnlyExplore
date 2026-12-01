/**
 * Centralized Destination Metadata System
 * Backed by the Canonical Destination Registry (`src/lib/destinationRegistry.ts`)
 * so altitude, seasonal temperature ranges, and location labels are consistent across
 * all pages and never fabricate generic placeholders.
 */

import { CANONICAL_DESTINATIONS, findCanonicalDestination } from "./destinationRegistry";

export interface DestinationMeta {
  altitudeMeters: number;
  temp: { min: number; max: number };
  state: string;
  country: string;
}

export const destinationMetadata: Record<string, DestinationMeta> = Object.fromEntries(
  CANONICAL_DESTINATIONS.filter((d) => d.altitudeMeters !== null).map((d) => [
    d.slug,
    {
      altitudeMeters: d.altitudeMeters as number,
      temp: d.temp,
      state: d.state,
      country: d.country,
    },
  ])
);

/**
 * Format altitude from meters to a string including feet.
 */
export function formatAltitude(meters: number | string | undefined, destination?: string): string {
  const canonical = destination ? findCanonicalDestination(destination) : null;
  const metaMeters = canonical?.altitudeMeters ?? null;

  if (
    meters === undefined ||
    meters === "" ||
    meters === "Varies" ||
    meters === "Altitude unavailable" ||
    meters === "Currently unavailable"
  ) {
    if (metaMeters && metaMeters > 0) {
      const feet = Math.round(metaMeters * 3.28084);
      return `${metaMeters.toLocaleString()}m (${feet.toLocaleString()} ft)`;
    }
    return "Unavailable";
  }

  if (typeof meters === "string") {
    const cleaned = meters.replace(/^[~≈\s]+/, "").trim();
    if (/\d+\s*(m|meter|meters).*\d+\s*(ft|feet)/i.test(cleaned)) {
      return cleaned.replace(/meters?/gi, "m").replace(/feet/gi, "ft");
    }

    const match = cleaned.match(/([\d,]+(?:\.\d+)?)/);
    if (match) {
      const num = parseFloat(match[1].replace(/,/g, ""));
      if (!isNaN(num) && num > 0) {
        const feet = Math.round(num * 3.28084);
        return `${num.toLocaleString()}m (${feet.toLocaleString()} ft)`;
      }
    }

    if (metaMeters && metaMeters > 0) {
      const feet = Math.round(metaMeters * 3.28084);
      return `${metaMeters.toLocaleString()}m (${feet.toLocaleString()} ft)`;
    }
    return cleaned || "Unavailable";
  }

  if (typeof meters === "number" && meters > 0) {
    const feet = Math.round(meters * 3.28084);
    return `${meters.toLocaleString()}m (${feet.toLocaleString()} ft)`;
  }

  if (metaMeters && metaMeters > 0) {
    const feet = Math.round(metaMeters * 3.28084);
    return `${metaMeters.toLocaleString()}m (${feet.toLocaleString()} ft)`;
  }

  return "Unavailable";
}

/**
 * Get a temperature range for a destination.
 */
export function getTemperatureRange(destination: string, rawTemp?: string) {
  const canonical = findCanonicalDestination(destination);

  if (canonical) {
    return {
      min: canonical.temp.min,
      max: canonical.temp.max,
      formatted: `${canonical.temp.min}°C – ${canonical.temp.max}°C`,
    };
  }

  if (rawTemp && rawTemp !== "N/A" && rawTemp !== "Currently unavailable" && rawTemp !== "Unavailable") {
    return {
      min: null,
      max: null,
      formatted: rawTemp,
    };
  }

  return {
    min: null,
    max: null,
    formatted: "Unavailable",
  };
}

/**
 * Format location as "State, Country". Never falls back to "State, India" or assumes India blindly.
 */
export function formatLocation(destination: string, rawLocation?: string): string {
  const canonical = findCanonicalDestination(destination);
  if (canonical) {
    return canonical.state === canonical.country
      ? canonical.country
      : `${canonical.state}, ${canonical.country}`;
  }

  if (
    rawLocation &&
    rawLocation !== "N/A" &&
    rawLocation !== "Location unavailable" &&
    rawLocation !== "Currently unavailable" &&
    rawLocation !== "Unavailable"
  ) {
    const isGeneric = /^(State|Province|Region),\s*(India|Country)$/i.test(rawLocation.trim());
    if (!isGeneric) {
      return rawLocation
        .replace(/^(Northern|Southern|Eastern|Western|Central)\s+India,\s*/i, "")
        .trim();
    }
  }

  return "Unavailable";
}
