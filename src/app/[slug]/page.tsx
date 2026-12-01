import { redirect, notFound } from "next/navigation";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { safeDecodeURIComponent } from "@/lib/destinationRegistry";

interface RootSlugPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Legacy / Direct Root Slug Resolver:
 * - 24-hex ObjectId -> redirects to `/chat/<id>`
 * - Valid destination slug/name -> redirects to canonical `/destination/<slug>`
 * - Invalid/non-existent slug -> returns proper HTTP 404 (`notFound()`)
 */
export default async function RootSlugPage({ params }: RootSlugPageProps) {
  const { slug } = await params;
  const decoded = safeDecodeURIComponent(slug || "").trim();

  if (!decoded) {
    notFound();
  }

  // Forward legacy root ObjectId links (`/:chatId`) safely to `/chat/:chatId`
  if (/^[a-fA-F0-9]{24}$/.test(decoded)) {
    redirect(`/chat/${decoded}`);
  }

  const resolved = await resolveDestinationIdentity(decoded);
  if (!resolved) {
    notFound();
  }

  redirect(`/destination/${resolved.slug}`);
}
