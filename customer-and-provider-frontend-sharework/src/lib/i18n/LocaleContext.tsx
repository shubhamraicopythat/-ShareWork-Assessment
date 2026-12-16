"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  DEFAULT_LANGUAGE,
  FALLBACK_INR_TO,
  LANGUAGES,
  STORAGE_KEY_CURRENCY,
  STORAGE_KEY_CURRENCY_AUTO,
  STORAGE_KEY_LANG,
  type CurrencyCode,
  type LanguageCode,
} from "./config";
import { currencyForCountry, detectCountryByIp, guessCountrySync } from "./geo";
import { fetchLiveRates, getFallbackRates, type RatesMap } from "./rates";
import { t as translate, type TranslationKey } from "./translations";

type LocaleContextValue = {
  language: LanguageCode;
  currency: CurrencyCode;
  setLanguage: (code: LanguageCode) => void;
  setCurrency: (code: CurrencyCode) => void;
  t: (key: TranslationKey) => string;
  formatMoney: (amountInInr: number) => string;
  convertFromInr: (amountInInr: number) => number;
  rates: RatesMap;
  ratesLive: boolean;
  isRtl: boolean;
  languages: typeof LANGUAGES;
  currencies: typeof CURRENCIES;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw && (allowed as readonly string[]).includes(raw)) return raw as T;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(DEFAULT_LANGUAGE);
  const [currency, setCurrencyState] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [rates, setRates] = useState<RatesMap>(() => getFallbackRates());
  const [ratesLive, setRatesLive] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  // True once the visitor has picked a currency (now or in an earlier visit): auto-detection must never override it.
  const manualCurrencyRef = useRef(false);

  useEffect(() => {
    const lang = readStored(
      STORAGE_KEY_LANG,
      LANGUAGES.map((l) => l.code),
      DEFAULT_LANGUAGE,
    );
    const curr = readStored(
      STORAGE_KEY_CURRENCY,
      CURRENCIES.map((c) => c.code),
      DEFAULT_CURRENCY,
    );
    setLanguageState(lang);
    setCurrencyState(curr);
    setHydrated(true);

    let cancelled = false;

    // Default currency from the visitor's country — only when they have not chosen one themselves.
    let hasManualChoice = false;
    try {
      hasManualChoice = localStorage.getItem(STORAGE_KEY_CURRENCY) !== null;
    } catch {
      /* ignore */
    }
    manualCurrencyRef.current = hasManualChoice;

    if (!hasManualChoice) {
      const allowed = CURRENCIES.map((c) => c.code) as readonly string[];
      const apply = (code: CurrencyCode | null) => {
        if (!code || cancelled || manualCurrencyRef.current) return;
        setCurrencyState(code);
      };

      let cached: string | null = null;
      try {
        cached = localStorage.getItem(STORAGE_KEY_CURRENCY_AUTO);
      } catch {
        /* ignore */
      }

      if (cached && allowed.includes(cached)) {
        apply(cached as CurrencyCode);
      } else {
        // Instant offline guess (timezone / browser language), then the accurate IP lookup.
        apply(currencyForCountry(guessCountrySync()));
        detectCountryByIp().then((country) => {
          const detected = currencyForCountry(country);
          if (!detected) return;
          apply(detected);
          try {
            localStorage.setItem(STORAGE_KEY_CURRENCY_AUTO, detected);
          } catch {
            /* ignore */
          }
        });
      }
    }

    fetchLiveRates().then((r) => {
      if (cancelled) return;
      setRates(r);
      setRatesLive(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = language;
    const rtl = LANGUAGES.find((l) => l.code === language)?.rtl;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
  }, [language, hydrated]);

  const setLanguage = useCallback((code: LanguageCode) => {
    setLanguageState(code);
    try {
      localStorage.setItem(STORAGE_KEY_LANG, code);
    } catch {
      /* ignore */
    }
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    manualCurrencyRef.current = true;
    setCurrencyState(code);
    try {
      localStorage.setItem(STORAGE_KEY_CURRENCY, code);
    } catch {
      /* ignore */
    }
  }, []);

  const convertFromInr = useCallback(
    (amountInInr: number) => {
      const rate = rates[currency] ?? FALLBACK_INR_TO[currency] ?? 1;
      return amountInInr * rate;
    },
    [currency, rates],
  );

  const formatMoney = useCallback(
    (amountInInr: number) => {
      const converted = convertFromInr(amountInInr);
      const meta = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
      const fraction = currency === "INR" || currency === "JPY" ? 0 : 2;
      return new Intl.NumberFormat(meta.locale, {
        style: "currency",
        currency: currency,
        maximumFractionDigits: fraction,
      }).format(converted);
    },
    [currency, convertFromInr],
  );

  const t = useCallback(
    (key: TranslationKey) => translate(language, key),
    [language],
  );

  const isRtl = Boolean(LANGUAGES.find((l) => l.code === language)?.rtl);

  const value = useMemo<LocaleContextValue>(
    () => ({
      language,
      currency,
      setLanguage,
      setCurrency,
      t,
      formatMoney,
      convertFromInr,
      rates,
      ratesLive,
      isRtl,
      languages: LANGUAGES,
      currencies: CURRENCIES,
    }),
    [
      language,
      currency,
      setLanguage,
      setCurrency,
      t,
      formatMoney,
      convertFromInr,
      rates,
      ratesLive,
      isRtl,
    ],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      language: DEFAULT_LANGUAGE,
      currency: DEFAULT_CURRENCY,
      setLanguage: () => {},
      setCurrency: () => {},
      t: (key) => translate(DEFAULT_LANGUAGE, key),
      formatMoney: (amount) =>
        new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(amount),
      convertFromInr: (n) => n,
      rates: getFallbackRates(),
      ratesLive: false,
      isRtl: false,
      languages: LANGUAGES,
      currencies: CURRENCIES,
    };
  }
  return ctx;
}
