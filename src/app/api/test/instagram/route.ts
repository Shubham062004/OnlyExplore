import { adminApi } from "@/lib/adminAccess";
import { NextResponse } from 'next/server';
import type { NormalizedTestResult } from '@/lib/testCenter/types';

async function handleGET() {
  const configured = Boolean(process.env.APIFY_API_TOKEN?.trim());
  const result: NormalizedTestResult = {
    success: configured,
    service: 'Apify Instagram Scraper',
    category: 'Social Media',
    configured,
    authenticated: false,
    reachable: false,
    httpStatus: 200,
    responseTimeMs: 0,
    testedAt: new Date().toISOString(),
    resultSummary: configured
      ? 'APIFY_API_TOKEN is set. Open a destination’s Social Pulse to verify live content.'
      : 'Set APIFY_API_TOKEN in the server environment to enable Instagram content.',
    envStatus: [{
      name: 'APIFY_API_TOKEN',
      configured,
      required: true,
      description: 'Server-side Apify API token for the Instagram Scraper Actor.',
    }],
    error: configured ? null : {
      code: 'NOT_CONFIGURED',
      message: 'APIFY_API_TOKEN is missing',
      category: 'CONFIGURATION',
    },
  };
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}

export const GET = adminApi(handleGET);
