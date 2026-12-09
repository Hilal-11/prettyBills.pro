import type { MetadataRoute } from "next"

import { PUBLIC_PAGES, sitemapUrls } from "@/lib/seo"
import { getSiteUrl } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapUrls(getSiteUrl()).map((url, i) => ({
    url,
    changeFrequency: "weekly",
    priority: PUBLIC_PAGES[i] === "/" ? 1 : 0.8,
  }))
}
