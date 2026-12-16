import type { CurrencyCode } from "./config";

/**
 * Country -> default currency. Only the currencies ShareWork supports are used;
 * any other country falls back to USD (the international default).
 */
const EURO_COUNTRIES = [
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT",
  "LU", "MT", "NL", "PT", "SK", "SI", "ES", "AD", "MC", "SM", "VA", "ME", "XK",
];

const COUNTRY_CURRENCY: Record<string, CurrencyCode> = {
  IN: "INR",
  GB: "GBP", GG: "GBP", JE: "GBP", IM: "GBP",
  AE: "AED",
  JP: "JPY",
  SG: "SGD",
  AU: "AUD", CX: "AUD", CC: "AUD", NF: "AUD",
  ...Object.fromEntries(EURO_COUNTRIES.map((c) => [c, "EUR" as CurrencyCode])),
};

export function currencyForCountry(country: string | null | undefined): CurrencyCode | null {
  if (!country) return null;
  const code = country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return COUNTRY_CURRENCY[code] ?? "USD";
}

/** Instant, offline guess from the browser's timezone (no network, no permission prompt). */
function countryFromTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return null;
    if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "IN";
    if (tz === "Asia/Dubai") return "AE";
    if (tz === "Asia/Tokyo") return "JP";
    if (tz === "Asia/Singapore") return "SG";
    if (tz === "Europe/London") return "GB";
    if (tz.startsWith("Australia/")) return "AU";
  } catch {
    /* ignore */
  }
  return null;
}

/** Offline guess from the region part of the browser language, e.g. "en-IN" -> IN. */
function countryFromBrowserLanguage(): string | null {
  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of langs) {
      const region = lang?.split("-")[1];
      if (region && /^[A-Za-z]{2}$/.test(region)) return region.toUpperCase();
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Synchronous best guess, used to avoid a visible currency flash while the IP lookup runs. */
export function guessCountrySync(): string | null {
  return countryFromTimeZone() ?? countryFromBrowserLanguage();
}

/**
 * IP-based country lookup (the accurate source). Free, keyless, HTTPS.
 * Returns null on timeout, network failure or an ad-blocker so callers can fall back.
 */
export async function detectCountryByIp(timeoutMs = 2500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.country.is/", {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { country?: string };
    return typeof data.country === "string" && /^[A-Za-z]{2}$/.test(data.country)
      ? data.country.toUpperCase()
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
