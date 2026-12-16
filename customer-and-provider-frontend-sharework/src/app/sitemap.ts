import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Public, indexable marketing pages only. /search, /browse, /auth, /checkout and
 * the signed-in app screens are intentionally absent: they are noindexed or
 * redirect away. Add /services/<slug> entries here when those pages exist.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: siteUrl("/"), lastModified, changeFrequency: "weekly", priority: 1 },
    { url: siteUrl("/services"), lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: siteUrl("/explore/technology"), lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: siteUrl("/explore/talent"), lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: siteUrl("/explore/marketing-creatives"), lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: siteUrl("/live-projects"), lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: siteUrl("/business"), lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: siteUrl("/payments"), lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: siteUrl("/faq"), lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: siteUrl("/guides"), lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: siteUrl("/about"), lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: siteUrl("/grievance"), lastModified, changeFrequency: "yearly", priority: 0.4 },
    { url: siteUrl("/privacy"), lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: siteUrl("/terms"), lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}
