import {
  CURRENCIES,
  FALLBACK_INR_TO,
  FX_API_URL,
  RATES_TTL_MS,
  STORAGE_KEY_RATES,
  STORAGE_KEY_RATES_TS,
  type CurrencyCode,
} from "./config";

export type RatesMap = Record<CurrencyCode, number>;

function readCachedRates(): RatesMap | null {
  if (typeof window === "undefined") return null;
  try {
    const ts = Number(localStorage.getItem(STORAGE_KEY_RATES_TS) || 0);
    if (!ts || Date.now() - ts > RATES_TTL_MS) return null;
    const raw = localStorage.getItem(STORAGE_KEY_RATES);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RatesMap>;
    const out = { ...FALLBACK_INR_TO };
    for (const c of CURRENCIES) {
      if (typeof parsed[c.code] === "number" && parsed[c.code]! > 0) {
        out[c.code] = parsed[c.code]!;
      }
    }
    out.INR = 1;
    return out;
  } catch {
    return null;
  }
}

function writeCachedRates(rates: RatesMap) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_RATES, JSON.stringify(rates));
    localStorage.setItem(STORAGE_KEY_RATES_TS, String(Date.now()));
  } catch {
    /* ignore quota */
  }
}

/**
 * Fetch live INR→currency rates. Falls back to cache, then static FALLBACK_INR_TO.
 * Uses open.er-api.com (free, no API key).
 */
export async function fetchLiveRates(): Promise<RatesMap> {
  const cached = readCachedRates();
  if (cached) return cached;

  try {
    const res = await fetch(FX_API_URL);
    if (!res.ok) throw new Error(`FX API ${res.status}`);
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (data.result !== "success" || !data.rates) throw new Error("Invalid FX response");

    const rates: RatesMap = { ...FALLBACK_INR_TO, INR: 1 };
    for (const c of CURRENCIES) {
      if (c.code === "INR") continue;
      const r = data.rates[c.code];
      if (typeof r === "number" && r > 0) rates[c.code] = r;
    }
    writeCachedRates(rates);
    return rates;
  } catch {
    return cached ?? { ...FALLBACK_INR_TO };
  }
}

export function getFallbackRates(): RatesMap {
  return { ...FALLBACK_INR_TO };
}
