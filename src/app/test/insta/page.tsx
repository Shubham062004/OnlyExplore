'use client';

import { TestDetailPage } from '@/components/testCenter/TestDetailPage';

export default function InstagramTestPage() {
  return (
    <TestDetailPage
      title="Apify Instagram Scraper"
      category="Social Media"
      description="Checks whether the server has an Apify token. This check uses zero Apify requests."
      apiEndpoint="/api/test/instagram"
      requiredEnvVars={[{
        name: 'APIFY_API_TOKEN',
        description: 'Apify API token for the Instagram Scraper Actor.',
        serverOnly: true,
      }]}
      howItWorks="Social Pulse retrieves public Instagram posts and reels by destination hashtag. Trending and search reuse the same cached batch."
      fixGuide={{
        portalName: 'Apify Console',
        portalUrl: 'https://console.apify.com/settings/integrations',
        steps: [
          'Create an Apify API token.',
          'Set APIFY_API_TOKEN in the server environment and restart Next.js.',
          'Open a destination and check the Social Pulse section for Instagram cards.',
        ],
      }}
    />
  );
}
