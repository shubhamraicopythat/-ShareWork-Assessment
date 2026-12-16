/**
 * Public origin used by canonical URLs, Open Graph, robots.txt and sitemap.xml.
 * Set NEXT_PUBLIC_SITE_URL on the host; the production domain is the fallback.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://thesharework.com"
).replace(/\/$/, "");

export const siteUrl = (path = "/"): string =>
  `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** Serialises JSON-LD without letting a value close the <script> element. */
export const jsonLd = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, "\\u003c");
