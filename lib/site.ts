/**
 * Single source of truth for the app's canonical site URL.
 *
 * Precedence (see https://github.com/Hilal-11/prettyBills.pro/issues/18):
 * 1. NEXT_PUBLIC_SITE_URL — explicit deployment URL.
 * 2. VERCEL_PROJECT_PRODUCTION_URL — set automatically by Vercel on production deployments only
 *    (host only, so the https:// scheme is added here).
 * 3. PRETTYBILL_PUBLIC_URL — legacy alias, kept for existing deployments (now ranked after NEXT_PUBLIC_SITE_URL and the Vercel production host).
 * 4. The caller's fallback ("http://localhost:3000" when omitted).
 *
 * Use this instead of hard-coding a production domain or reading the
 * env vars above directly.
 */
export function getConfiguredSiteUrl(): string | undefined {
  const vercelHost = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (vercelHost ? `https://${vercelHost}` : undefined) ??
    process.env.PRETTYBILL_PUBLIC_URL
  const value = raw?.trim()
  return value ? value.replace(/\/+$/, "") : undefined
}

export function getSiteUrl(fallback = "http://localhost:3000"): string {
  return getConfiguredSiteUrl() ?? fallback.replace(/\/+$/, "")
}
