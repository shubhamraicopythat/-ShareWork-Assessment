import { api } from "@/lib/api";
import { GIG_CATEGORIES } from "@/lib/express";

type CategoryRow = { name?: string };

let cachedNames: string[] | null = null;
let inflight: Promise<string[]> | null = null;

export async function fetchActiveCategories(): Promise<string[]> {
  if (cachedNames) return cachedNames;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const res = await api<{ categories?: CategoryRow[] }>("/api/categories");
      const names = (res.categories ?? []).map((item) => String(item.name ?? "").trim()).filter(Boolean);
      if (names.length > 0) {
        cachedNames = names;
        return names;
      }
    } catch {
      // Use the seeded system names when the public category API is unavailable.
    }
    cachedNames = [...GIG_CATEGORIES];
    return cachedNames;
  })().finally(() => {
    inflight = null;
  });

  return inflight;
}
