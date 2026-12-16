const OBJECT_ID = /^[a-fA-F0-9]{24}$/;
const TARGET_KEY = "sw_provider_target";

export function isProviderId(value: string | null | undefined): value is string {
  return typeof value === "string" && OBJECT_ID.test(value);
}

/** Shareable profile path. Signed-in visitors open the profile, others get it inside Search. */
export function providerProfilePath(id: string): string {
  return isProviderId(id) ? `/providers/${id}` : "";
}

/** Reads `?provider=<id>` from a location search string. Returns "" when absent or malformed. */
export function providerIdFromSearch(search: string): string {
  if (!search) return "";
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  return parseProviderTarget(params.get("provider"));
}

export function parseProviderTarget(value: unknown): string {
  return typeof value === "string" && OBJECT_ID.test(value) ? value : "";
}

/**
 * The link survives the SPA's URL cleanup because it is remembered here first,
 * the same way conversation links are, so a refresh still lands on the profile.
 */
export function rememberProviderTarget(id: string) {
  if (typeof window === "undefined") return;
  const parsed = parseProviderTarget(id);
  if (!parsed) return;
  window.sessionStorage.setItem(TARGET_KEY, parsed);
}

export function readProviderTarget(): string {
  if (typeof window === "undefined") return "";
  return parseProviderTarget(window.sessionStorage.getItem(TARGET_KEY));
}

export function clearProviderTarget() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TARGET_KEY);
}

/** Absolute URL for copying and sharing; relative off-browser. */
export function providerShareUrl(id: string, origin?: string): string {
  const path = providerProfilePath(id);
  if (!path) return "";
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return base ? `${base.replace(/\/$/, "")}${path}` : path;
}
