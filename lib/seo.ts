import { FEATURES } from "../config/features.ts"

/**
 * Crawl rules for app/sitemap.ts and app/robots.ts.
 * See https://github.com/Hilal-11/prettyBills.pro/issues/19.
 */

/** Public marketing pages listed in sitemap.xml. Add /privacy and /terms here once they exist. */
export const PUBLIC_PAGES = ["/", "/templates", "/pricing", "/developers", "/help"] as const

/**
 * Share links (client invoices, quotes, receipts, credit notes) and their print views.
 * They must never be indexed; the pages also set `robots: { index: false }` as a second safeguard.
 */
export const SHARE_PREFIXES = ["/i/", "/q/", "/r/", "/cn/", "/print/"] as const

/** Every route that only makes sense behind a sign-in: the sidebar features plus a few extras. */
export function privatePaths(): string[] {
  const publicPages = new Set<string>(PUBLIC_PAGES)
  const featurePaths = Object.values(FEATURES)
    .map((f) => ("path" in f ? f.path : undefined))
    .filter((p): p is string => !!p && !publicPages.has(p))
  return [...new Set(["/api/", "/auth/", "/create", "/coming-soon/", ...featurePaths])]
}

export function disallowedPaths(): string[] {
  return [...SHARE_PREFIXES, ...privatePaths()]
}

export function sitemapUrls(siteUrl: string): string[] {
  const base = siteUrl.replace(/\/+$/, "")
  return PUBLIC_PAGES.map((path) => (path === "/" ? base : `${base}${path}`))
}
