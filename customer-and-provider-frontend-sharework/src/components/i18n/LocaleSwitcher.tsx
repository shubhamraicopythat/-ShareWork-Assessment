"use client";

import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { useLocale } from "@/lib/i18n/LocaleContext";
import type { CurrencyCode, LanguageCode } from "@/lib/i18n/config";

type Props = {
  /** Show the current language and currency next to the globe from `sm` up. */
  showLabel?: boolean;
  className?: string;
};

/**
 * One globe button for both locale choices. The panel lists every language and
 * every currency in a single scrollable dropdown so a visitor on any screen can
 * change either without hunting through settings. It always opens under the
 * globe, on phones as well.
 */
export default function LocaleSwitcher({ showLabel = false, className = "" }: Props) {
  const { language, currency, setLanguage, setCurrency, t, languages, currencies } = useLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentLang = languages.find((item) => item.code === language);
  const currentCurrency = currencies.find((item) => item.code === currency);
  const buttonLabel = `${t("common.language")} / ${t("common.currency")}`;

  return (
    <div ref={ref} className={`relative shrink-0 ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`${buttonLabel}: ${currentLang?.label ?? language}, ${currentCurrency?.label ?? currency}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`flex h-9 items-center justify-center gap-2 rounded-full border bg-white text-[#4D535B] transition hover:border-[#C7CAD0] hover:bg-[#F7F8F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14A800]/40 ${
          open ? "border-[#BFC3C9] bg-[#F7F8F9]" : "border-[#E4E5E7]"
        } ${showLabel ? "px-2.5 sm:px-3" : "w-9"}`}
      >
        <Globe size={17} strokeWidth={1.9} aria-hidden="true" />
        {showLabel ? (
          <span className="hidden whitespace-nowrap text-[12px] font-semibold sm:inline">
            {currentLang?.nativeLabel ?? language} · {currency}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={buttonLabel}
          className="absolute end-0 top-full z-[120] mt-2 w-[min(80vw,262px)] overflow-hidden rounded-[12px] border border-[#E6E7E9] bg-white shadow-[0_16px_40px_rgba(16,20,26,0.16)]"
        >
          <div className="flex h-[min(64vh,420px)] flex-col">
            <section className="flex min-h-0 flex-1 flex-col">
              <p className="shrink-0 px-3.5 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.1em] text-[#9B9EA3]">
                {t("common.language")}
              </p>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 [scrollbar-color:#D6D8DB_transparent] [scrollbar-width:thin]">
                {languages.map((item) => {
                const active = item.code === language;
                return (
                  <button
                    key={item.code}
                    type="button"
                    lang={item.code}
                    aria-pressed={active}
                    onClick={() => {
                      setLanguage(item.code as LanguageCode);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3.5 py-[7px] text-start transition ${
                      active ? "bg-[#E9F8F0] font-semibold text-[#128B4C]" : "text-[#2F3237] hover:bg-[#F6F7F8]"
                    }`}
                  >
                      <span className="truncate text-[12.5px] leading-5">{item.nativeLabel}</span>
                      <span
                        className={`shrink-0 text-[11px] leading-5 ${
                          active ? "font-normal text-[#7E8389]" : "text-[#A3A6AB]"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="flex min-h-0 flex-1 flex-col border-t border-[#EFF0F2]">
              <p className="shrink-0 px-3.5 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.1em] text-[#9B9EA3]">
                {t("common.currency")}
              </p>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 [scrollbar-color:#D6D8DB_transparent] [scrollbar-width:thin]">
                {currencies.map((item) => {
                const active = item.code === currency;
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCurrency(item.code as CurrencyCode);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3.5 py-[7px] text-start transition ${
                      active ? "bg-[#E9F8F0] font-semibold text-[#128B4C]" : "text-[#2F3237] hover:bg-[#F6F7F8]"
                    }`}
                  >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="w-4 shrink-0 text-[12.5px] leading-5">{item.symbol}</span>
                        <span className="truncate text-[12.5px] leading-5">{item.code}</span>
                      </span>
                      <span
                        className={`shrink-0 text-[11px] leading-5 ${
                          active ? "font-normal text-[#7E8389]" : "text-[#A3A6AB]"
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
