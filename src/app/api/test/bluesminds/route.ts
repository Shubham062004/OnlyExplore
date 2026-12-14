import { adminApi } from "@/lib/adminAccess";
import { NextRequest, NextResponse } from 'next/server';
import { NormalizedTestResult } from '@/lib/testCenter/types';
import { maskSecret, sanitizeError, classifyError } from '@/lib/testCenter/serverUtils';
import {
  BLUESMINDS_DEFAULT_MODEL,
  BLUESMINDS_FALLBACK_MODEL,
  callBluesMindsChat,
  getBluesMindsApiKey,
  getPreferredBluesMindsModel,
} from '@/lib/bluesminds';

async function runBluesMindsProbe(prompt: string, requestedModel?: string) {
  const start = performance.now();
  const apiKey = getBluesMindsApiKey();
  const configuredModel = requestedModel || getPreferredBluesMindsModel();

  const envStatus = [
    {
      name: 'BLUESMINDS_API_KEY',
      configured: Boolean(apiKey),
      maskedValue: maskSecret(apiKey),
      required: true,
      description: 'BluesMinds OpenAI-compatible API key used for trial AI routing.',
    },
    {
      name: 'BLUESMINDS_MODEL',
      configured: Boolean(process.env.BLUESMINDS_MODEL),
      maskedValue: process.env.BLUESMINDS_MODEL || `${BLUESMINDS_DEFAULT_MODEL} (default)`,
      required: false,
      description: 'Optional model override (defaults to active Nemotron 3.5 / auto-fallback).',
    },
  ];

  if (!apiKey) {
    const res: NormalizedTestResult = {
      success: false,
      service: 'BluesMinds AI',
      category: 'AI & Intelligence',
      configured: false,
      authenticated: false,
      reachable: false,
      httpStatus: 400,
      responseTimeMs: Math.round(performance.now() - start),
      testedAt: new Date().toISOString(),
      resultSummary: 'BLUESMINDS_API_KEY is not configured in environment.',
      envStatus,
      error: {
        code: 'NOT_CONFIGURED',
        message: 'BluesMinds API key missing',
        category: 'CONFIGURATION',
        likelyCause: 'BLUESMINDS_API_KEY is not set in .env',
        fixSteps: [
          'Obtain an API key from BluesMinds',
          'Add BLUESMINDS_API_KEY=your_key to .env',
          'Restart your Next.js server',
        ],
      },
    };
    return NextResponse.json(res, { status: 200 });
  }

  try {
    const result = await callBluesMindsChat({
      prompt,
      model: configuredModel,
      temperature: 0.7,
      maxTokens: 1500,
      timeoutMs: 15000,
    });

    const res: NormalizedTestResult = {
      success: true,
      service: 'BluesMinds AI',
      category: 'AI & Intelligence',
      configured: true,
      authenticated: true,
      reachable: true,
      httpStatus: 200,
      responseTimeMs: result.durationMs,
      testedAt: new Date().toISOString(),
      resultSummary: `BluesMinds chat completion succeeded using ${result.model}.`,
      envStatus,
      data: {
        endpoint: 'https://api.bluesminds.com/v1/chat/completions',
        requestedModel: configuredModel,
        activeModel: result.model,
        fallbackModel: BLUESMINDS_FALLBACK_MODEL,
        eolNote: 'openai/gpt-oss-20b reached EOL on 2026-11-18 (410); active model used cleanly.',
        prompt,
        response: result.text,
        usage: result.usage,
      },
      capabilities: {
        chatCompletions: 'supported',
        jsonItineraries: 'supported',
        destinationGuides: 'supported',
      },
    };
    return NextResponse.json(res, { status: 200 });
  } catch (error: any) {
    const duration = Math.round(performance.now() - start);
    const errMsg = error?.message || 'BluesMinds request failed';
    const classification = classifyError(500, errMsg, 'BluesMinds AI');

    const res: NormalizedTestResult = {
      success: false,
      service: 'BluesMinds AI',
      category: 'AI & Intelligence',
      configured: true,
      authenticated: !errMsg.includes('401') && !errMsg.includes('403'),
      reachable: !errMsg.toLowerCase().includes('timeout'),
      httpStatus: 500,
      responseTimeMs: duration,
      testedAt: new Date().toISOString(),
      resultSummary: `BluesMinds request failed: ${sanitizeError(errMsg)}`,
      envStatus,
      error: {
        code: error?.name || 'BLUESMINDS_ERROR',
        message: sanitizeError(errMsg),
        category: classification.category,
        likelyCause: classification.likelyCause,
        fixSteps: classification.fixSteps,
      },
    };
    return NextResponse.json(res, { status: 200 });
  }
}

async function handleGET(req: NextRequest) {
  const prompt =
    req.nextUrl.searchParams.get('prompt') ||
    'Explain quantum entanglement in one paragraph.';
  const model = req.nextUrl.searchParams.get('model') || undefined;
  return runBluesMindsProbe(prompt, model);
}

async function handlePOST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const prompt =
    String(body?.prompt || '').trim() ||
    'Explain quantum entanglement in one paragraph.';
  const model = body?.model ? String(body.model).trim() : undefined;
  return runBluesMindsProbe(prompt, model);
}

export const GET = adminApi(handleGET);
export const POST = adminApi(handlePOST);
