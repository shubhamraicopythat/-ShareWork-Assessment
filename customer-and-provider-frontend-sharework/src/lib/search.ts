import { api } from "@/lib/api";
import { GIG_CATEGORIES } from "@/lib/express";
import type { DiscoveryProvider } from "@/lib/express";

export type SearchCategory = {
  id: string;
  name: string;
  slug?: string;
  /** Unique visible providers in this category. */
  providers: number;
};

export type SearchPageData = {
  providers: DiscoveryProvider[];
  total: number;
  page: number;
  categories: SearchCategory[];
};

export type TalentFilters = {
  minExperience?: string;
  location?: string;
  employment?: string;
  availability?: string;
  /** Budget range, applied to the provider's starting price. */
  budgetMin?: string;
  budgetMax?: string;
};

/** Public landing search — no auth required. */
export async function fetchSearchPage(
  query: string,
  page = 1,
  category = "",
  subcategory = "",
  engagement = "",
  talent: TalentFilters = {},
): Promise<SearchPageData> {
  const trimmed = query.trim();
  const params = new URLSearchParams();
  if (trimmed) params.set("search", trimmed);
  if (category.trim()) params.set("category", category.trim());
  if (subcategory.trim()) params.set("subcategory", subcategory.trim());
  // "hourly" narrows discovery to providers who enabled hourly hiring.
  if (engagement.trim()) params.set("engagement", engagement.trim());
  // Talent filters are applied by MongoDB, not by slicing the current page.
  if (talent.minExperience?.trim()) params.set("minExperience", talent.minExperience.trim());
  if (talent.location?.trim()) params.set("location", talent.location.trim());
  if (talent.employment?.trim()) params.set("employment", talent.employment.trim());
  if (talent.availability?.trim()) params.set("availability", talent.availability.trim());
  if (talent.budgetMin?.trim()) params.set("budgetMin", talent.budgetMin.trim());
  if (talent.budgetMax?.trim()) params.set("budgetMax", talent.budgetMax.trim());
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  const res = await api<Partial<SearchPageData> & { categories?: SearchCategory[] }>(
    `/api/search${qs ? `?${qs}` : ""}`,
  );
  return {
    providers: Array.isArray(res.providers) ? res.providers : [],
    total: Number(res.total ?? 0),
    page: Number(res.page ?? page),
    categories: Array.isArray(res.categories) ? res.categories : [],
  };
}

/**
 * One provider's public card, used by a shared profile link before sign-in.
 * Returns null when the provider is unknown or not publicly visible.
 */
export async function fetchProviderPreview(id: string): Promise<DiscoveryProvider | null> {
  try {
    const res = await api<{ provider?: DiscoveryProvider | null }>(
      `/api/providers/${encodeURIComponent(id)}/profile`,
    );
    return res.provider ?? null;
  } catch {
    return null;
  }
}

/** Popular categories with a safe fallback when the API is unavailable. */
export async function fetchPopularCategories(): Promise<SearchCategory[]> {
  try {
    const data = await fetchSearchPage("", 1);
    if (data.categories.length > 0) return data.categories;
  } catch {
    // Fall through to static fallback below.
  }
  return GIG_CATEGORIES.map((name, i) => ({ id: `fallback-${i}`, name, providers: 0 }));
}
