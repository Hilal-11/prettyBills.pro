import type { MetadataRoute } from "next"

import { disallowedPaths } from "@/lib/seo"
import { getSiteUrl } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl()
  return {
    rules: { userAgent: "*", allow: "/", disallow: disallowedPaths() },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
