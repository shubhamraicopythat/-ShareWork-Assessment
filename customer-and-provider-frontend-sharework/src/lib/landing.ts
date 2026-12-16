import { api } from "@/lib/api";

export type LandingCategory = {
  id: string;
  name: string;
  slug?: string;
  providers: number;
  subtitle?: string;
  gigs?: number;
  isActive?: boolean;
  isSystem?: boolean;
};

export type LandingPopularService = {
  id: string;
  providerId: string;
  title: string;
  category?: string;
  description?: string;
  provider: {
    id: string;
    name: string;
    avatar?: string;
  };
  rating: number;
  reviewsCount?: number;
  startingPrice: number | null;
  tags: string[];
  coverImage?: {
    id: string;
    url?: string;
    originalName?: string;
  } | null;
  orders?: number;
  views?: number;
};

export type LandingPageData = {
  categories: LandingCategory[];
  popularServices: LandingPopularService[];
};

/** Keep first card per provider; cap at 15 unique providers. */
export function uniquePopularProviders(
  services: LandingPopularService[],
  limit = 15,
): LandingPopularService[] {
  const seen = new Set<string>();
  const out: LandingPopularService[] = [];
  for (const item of services) {
    const providerKey = String(item.providerId || item.provider?.id || "").trim();
    if (!providerKey || seen.has(providerKey)) continue;
    seen.add(providerKey);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

const LANDING_CLIENT_TTL_MS = 30_000;
let landingCache: { value: LandingPageData; expiresAt: number } | null = null;
let landingInFlight: Promise<LandingPageData> | null = null;

export async function fetchLandingPage(): Promise<LandingPageData> {
  if (landingCache && landingCache.expiresAt > Date.now()) {
    return landingCache.value;
  }
  if (landingInFlight) return landingInFlight;

  landingInFlight = (async () => {
    const res = await api<{
      categories?: LandingCategory[];
      popularServices?: LandingPopularService[];
    }>("/api/landing");

    const popularServices = uniquePopularProviders(
      Array.isArray(res.popularServices) ? res.popularServices : [],
      15,
    );

    const value: LandingPageData = {
      categories: Array.isArray(res.categories) ? res.categories : [],
      popularServices,
    };
    landingCache = { value, expiresAt: Date.now() + LANDING_CLIENT_TTL_MS };
    return value;
  })().finally(() => {
    landingInFlight = null;
  });

  return landingInFlight;
}

export function formatExpertCount(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (n >= 1000) {
    const thousands = n / 1000;
    const text = thousands >= 10 ? thousands.toFixed(0) : thousands.toFixed(1).replace(/\.0$/, "");
    return `${text}k+ experts`;
  }
  return `${n} expert${n === 1 ? "" : "s"}`;
}

export function formatStartingPrice(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return "—";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount));
}
