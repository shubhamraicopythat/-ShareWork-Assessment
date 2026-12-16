/** Supported languages and currencies for ShareWork */

export const LANGUAGES = [
  { code: "en", label: "English", nativeLabel: "English", rtl: false, },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", rtl: false, },
  { code: "es", label: "Spanish", nativeLabel: "Español", rtl: false, },
  { code: "ar", label: "Arabic", nativeLabel: "العربية", rtl: true, },
  { code: "fr", label: "French", nativeLabel: "Français", rtl: false, },
  { code: "de", label: "German", nativeLabel: "Deutsch", rtl: false, },
  { code: "pt", label: "Portuguese", nativeLabel: "Português", rtl: false, },
  { code: "zh", label: "Chinese", nativeLabel: "中文", rtl: false, },
  { code: "ja", label: "Japanese", nativeLabel: "日本語", rtl: false, },
  { code: "ko", label: "Korean", nativeLabel: "한국어", rtl: false, },
  { code: "ru", label: "Russian", nativeLabel: "Русский", rtl: false, },
  { code: "it", label: "Italian", nativeLabel: "Italiano", rtl: false, },
  { code: "tr", label: "Turkish", nativeLabel: "Türkçe", rtl: false, },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const CURRENCIES = [
  { code: "INR", symbol: "₹", label: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", label: "US Dollar", locale: "en-US" },
  { code: "EUR", symbol: "€", label: "Euro", locale: "de-DE" },
  { code: "GBP", symbol: "£", label: "British Pound", locale: "en-GB" },
  { code: "AED", symbol: "د.إ", label: "UAE Dirham", locale: "ar-AE" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen", locale: "ja-JP" },
  { code: "SGD", symbol: "S$", label: "Singapore Dollar", locale: "en-SG" },
  { code: "AUD", symbol: "A$", label: "Australian Dollar", locale: "en-AU" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

/**
 * Fallback rates FROM INR when live API is unavailable.
 * Live rates override these at runtime.
 */
export const FALLBACK_INR_TO: Record<CurrencyCode, number> = {
  INR: 1,
  USD: 0.012,
  EUR: 0.011,
  GBP: 0.0095,
  AED: 0.044,
  JPY: 1.8,
  SGD: 0.016,
  AUD: 0.018,
};

/** @deprecated use FALLBACK_INR_TO or live rates from context */
export const INR_TO = FALLBACK_INR_TO;

export const DEFAULT_LANGUAGE: LanguageCode = "en";
export const DEFAULT_CURRENCY: CurrencyCode = "INR";

export const STORAGE_KEY_LANG = "sharework_lang";
export const STORAGE_KEY_CURRENCY = "sharework_currency";
/** Currency picked automatically from the visitor's country. Kept apart from STORAGE_KEY_CURRENCY,
 *  which only ever holds a choice the visitor made themselves and always wins. */
export const STORAGE_KEY_CURRENCY_AUTO = "sharework_currency_auto";
export const STORAGE_KEY_RATES = "sharework_fx_rates";
export const STORAGE_KEY_RATES_TS = "sharework_fx_rates_ts";

/** Cache live rates for 6 hours */
export const RATES_TTL_MS = 6 * 60 * 60 * 1000;

/** Free FX API (no key) — returns rates with base INR */
export const FX_API_URL = "https://open.er-api.com/v6/latest/INR";
