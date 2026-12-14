import { cacheService } from "@/services/cache.service";
import { adminApi } from "@/lib/adminAccess";
import { NextRequest, NextResponse } from 'next/server';
import { NormalizedTestResult } from '@/lib/testCenter/types';
import { convertUSDToINR, formatCurrency } from '@/lib/currency';

async function handleGET(_req: NextRequest) {
  const start = performance.now();

  const envStatus = [
    {
      name: 'CURRENCY_PROVIDER',
      configured: true,
      maskedValue: 'Internal Utility + Open Exchange API',
      required: false,
      description: 'Built-in Indian Rupee formatting & currency engine.',
    },
  ];

  try {
    // 1. Internal OnlyExplore conversion test
    const testUsd = 100;
    const internalInr = convertUSDToINR(testUsd);
    const formattedInr = formatCurrency(internalInr);

    type Rate = { value: number; date: string };
    const valid = (rate: unknown): rate is Rate => {
      if (!rate || typeof rate !== "object" || !("value" in rate) || !("date" in rate) ||
          typeof rate.value !== "number" || !Number.isFinite(rate.value) || rate.value <= 0 ||
          typeof rate.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rate.date)) return false;
      const age = Date.now() - Date.parse(rate.date);
      return age >= -86400000 && age <= 7 * 86400000;
    };
    const market = await cacheService.getOrSet("v1:currency:frankfurter:USD:INR", async () => {
      try {
        const response = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR", {
          signal: AbortSignal.timeout(6000), cache: "no-store",
        });
        if (!response.ok) return null;
        const data = await response.json();
        const rate = { value: data?.rates?.INR, date: data?.date };
        return valid(rate) ? rate : null;
      } catch { return null; }
    }, 3600, { validate: valid });
    const liveRate = market?.value ?? null;
    const liveDate = market?.date ?? null;

    const duration = Math.round(performance.now() - start);

    const res: NormalizedTestResult = {
      success: true,
      service: 'Currency Conversion',
      category: 'Commerce & Financial',
      configured: true,
      authenticated: true,
      reachable: true,
      httpStatus: 200,
      responseTimeMs: duration,
      testedAt: new Date().toISOString(),
      resultSummary: `Currency engine operational. $${testUsd} USD = ${formattedInr} (Published rate: ${liveRate ? `₹${liveRate}` : 'unavailable'}).`,
      envStatus,
      data: {
        sampleConversion: {
          usd: testUsd,
          convertedInr: internalInr,
          formatted: formattedInr,
        },
        staticConfiguredRate: 88.7,
        liveMarketRate: liveRate,
        rateDate: liveDate,
        supportedFormats: ['₹ (INR)', '$ (USD)', '€ (EUR)', '£ (GBP)'],
      },
      capabilities: {
        indianNumberingSystem: 'supported',
        lakhsAndCrores: 'supported',
        liveExchangeRateProbe: liveRate ? 'supported' : 'conditional',
      },
    };
    return NextResponse.json(res);
  } catch (error: any) {
    const duration = Math.round(performance.now() - start);
    const res: NormalizedTestResult = {
      success: false,
      service: 'Currency Conversion',
      category: 'Commerce & Financial',
      configured: true,
      authenticated: false,
      reachable: false,
      httpStatus: 500,
      responseTimeMs: duration,
      testedAt: new Date().toISOString(),
      resultSummary: `Currency calculation error: ${error.message}`,
      envStatus,
      error: {
        code: 'CURRENCY_CONVERSION_ERROR',
        message: error.message,
        category: 'UNKNOWN',
        likelyCause: 'Internal conversion utility error',
      },
    };
    return NextResponse.json(res, { status: 200 });
  }
}

export const GET = adminApi(handleGET);
