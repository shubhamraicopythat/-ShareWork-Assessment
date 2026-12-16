import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Faceted and signed-in URLs are disallowed, but bare /search stays crawlable so
 * its noindex metadata can be read. Private app screens are listed here as well
 * as carrying their own noindex.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/auth",
          "/checkout",
          "/conversations",
          "/dashboard",
          "/earnings",
          "/availability",
          "/projects",
          "/*?auth=",
          "/*?category=",
          "/*?q=",
          "/*?provider=",
          "/*?engagement=",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
