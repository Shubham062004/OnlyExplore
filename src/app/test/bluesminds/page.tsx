'use client';

import React from 'react';
import { TestDetailPage } from '@/components/testCenter/TestDetailPage';

export default function BluesMindsTestPage() {
  return (
    <TestDetailPage
      title="BluesMinds AI (Trial)"
      category="AI & Intelligence"
      description="Tests BluesMinds OpenAI-compatible chat completions (api.bluesminds.com) configured via BLUESMINDS_API_KEY, used as primary AI provider with automatic Gemini fallback."
      apiEndpoint="/api/test/bluesminds"
      requiredEnvVars={[
        {
          name: 'BLUESMINDS_API_KEY',
          description: 'BluesMinds bearer API key used for trial chat & itinerary generation.',
          serverOnly: true,
        },
        {
          name: 'BLUESMINDS_MODEL',
          description: 'Optional model override (defaults to nvidia/nemotron-3-nano-omni-30b-a3b-reasoning).',
          serverOnly: true,
        },
      ]}
      howItWorks="When BLUESMINDS_API_KEY is present in .env, OnlyExplore routes AI itineraries, edits, guides, experiences, and chat completions through BluesMinds first and automatically falls back to configured Gemini model on timeouts or schema errors."
      fixGuide={{
        portalName: 'BluesMinds API',
        portalUrl: 'https://api.bluesminds.com/v1/models',
        steps: [
          'Ensure BLUESMINDS_API_KEY is set cleanly inside .env.',
          'Note: openai/gpt-oss-20b reached EOL on 2026-11-18 (HTTP 410), so OnlyExplore defaults to nvidia/nemotron-3-nano-omni-30b-a3b-reasoning with nvidia/nemotron-3.5-lightning-30b-a3b fallback.',
          'Restart Next.js after modifying .env.',
        ],
      }}
    />
  );
}
