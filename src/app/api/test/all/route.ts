import { applyRateLimit } from "@/lib/rateLimit";
import { adminApi } from "@/lib/adminAccess";
import { NextRequest, NextResponse } from 'next/server';
import { NormalizedTestResult } from '@/lib/testCenter/types';

import { GET as testYoutube } from '../youtube/route';
import { GET as testGemini } from '../gemini/route';
import { GET as testBluesMinds } from '../bluesminds/route';
import { GET as testPlaces } from '../google-places/route';
import { GET as testMapbox } from '../mapbox/route';
import { GET as testUnsplash } from '../unsplash/route';
import { GET as testPexels } from '../pexels/route';
import { GET as testCloudinary } from '../cloudinary/route';
import { GET as testWeather } from '../weather/route';
import { GET as testMongodb } from '../mongodb/route';
import { GET as testRedis } from '../redis/route';
import { GET as testEmail } from '../email/route';
import { GET as testSms } from '../sms/route';
import { GET as testTurnstile } from '../turnstile/route';
import { GET as testGoogleAuth } from '../google-auth/route';
import { GET as testStripe } from '../stripe/route';
import { GET as testCurrency } from '../currency/route';
import { GET as testOpenRoute } from '../openroute/route';
import { GET as testOpenTripMap } from '../opentripmap/route';
import { GET as testInstagram } from '../instagram/route';

interface TestRunnerEntry {
  id: string;
  name: string;
  run: (req: NextRequest) => Promise<NextResponse>;
}

async function handleGET(req: NextRequest) {
  const limit = applyRateLimit("admin:batch-diagnostics", 2, 60000);
  if (!limit.success) return NextResponse.json({ error: "Diagnostics are rate-limited. Try again shortly." }, { status: 429 });
  const selected = new Set(req.nextUrl.searchParams.getAll("id"));
  const overallStart = performance.now();

  // Safe read-only tests (Email and SMS run config checks only, no messages sent)
  const testSuite: TestRunnerEntry[] = [
    { id: 'youtube', name: 'YouTube Data API v3', run: testYoutube },
    { id: 'gemini', name: 'Google Gemini AI', run: testGemini },
    { id: 'bluesminds', name: 'BluesMinds AI', run: testBluesMinds },
    { id: 'instagram', name: 'Apify Instagram Scraper', run: testInstagram },
    { id: 'google-places', name: 'Google Places API', run: testPlaces },
    { id: 'mapbox', name: 'Mapbox Navigation', run: testMapbox },
    { id: 'unsplash', name: 'Unsplash Images', run: testUnsplash },
    { id: 'pexels', name: 'Pexels Media', run: testPexels },
    { id: 'cloudinary', name: 'Cloudinary CDN', run: testCloudinary },
    { id: 'weather', name: 'OpenWeather API', run: testWeather },
    { id: 'mongodb', name: 'MongoDB Atlas', run: testMongodb },
    { id: 'redis', name: 'Upstash Redis / Cache', run: testRedis },
    { id: 'email', name: 'Resend Email (Config)', run: testEmail },
    { id: 'sms', name: 'Twilio SMS (Config)', run: testSms },
    { id: 'turnstile', name: 'Cloudflare Turnstile', run: testTurnstile },
    { id: 'google-auth', name: 'Google OAuth (NextAuth)', run: testGoogleAuth },
    { id: 'stripe', name: 'Stripe Payments', run: testStripe },
    { id: 'currency', name: 'Currency Conversion', run: testCurrency },
    { id: 'openroute', name: 'OpenRouteService', run: testOpenRoute },
    { id: 'opentripmap', name: 'OpenTripMap', run: testOpenTripMap },
  ];

  const activeTests = testSuite.filter(item => !selected.size || selected.has(item.id));
  if (!activeTests.length) return NextResponse.json({ error: "Choose at least one available diagnostic." }, { status: 400 });
  // Use small concurrent batches to limit outbound load.
  const results = [];
  for (let offset = 0; offset < activeTests.length; offset += 3) {
    results.push(...await Promise.allSettled(
    activeTests.slice(offset, offset + 3).map(async (testItem) => {
      const itemStart = performance.now();
      try {
        const url = new URL("/api/test/" + testItem.id, req.url);
        const nextRes = await testItem.run(new NextRequest(url, { headers: req.headers }));
        const data: NormalizedTestResult = await nextRes.json();
        return {
          id: testItem.id,
          name: testItem.name,
          status: 'fulfilled' as const,
          result: data,
        };
      } catch {
        const duration = Math.round(performance.now() - itemStart);
        const fallback: NormalizedTestResult = {
          success: false,
          service: testItem.name,
          category: 'Unknown',
          configured: false,
          authenticated: false,
          reachable: false,
          httpStatus: 500,
          responseTimeMs: duration,
          testedAt: new Date().toISOString(),
          resultSummary: "Diagnostic could not be completed.",
          envStatus: [],
          error: {
            code: 'RUNNER_ERROR',
            message: 'Diagnostic handler failed.',
            category: 'UNKNOWN',
          },
        };
        return {
          id: testItem.id,
          name: testItem.name,
          status: 'rejected' as const,
          result: fallback,
        };
      }
    })
    ));
  }

  const totalDuration = Math.round(performance.now() - overallStart);

  const mappedResults: Record<string, NormalizedTestResult> = {};
  let passedCount = 0;
  let configuredCount = 0;

  results.forEach((item) => {
    if (item.status === 'fulfilled') {
      mappedResults[item.value.id] = item.value.result;
      if (item.value.result.success) passedCount++;
      if (item.value.result.configured) configuredCount++;
    }
  });

  return NextResponse.json({
    success: true,
    totalTests: activeTests.length,
    passedCount,
    configuredCount,
    totalDurationMs: totalDuration,
    timestamp: new Date().toISOString(),
    results: mappedResults,
  });
}

export const GET = adminApi(handleGET);
