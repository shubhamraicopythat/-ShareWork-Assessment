"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Tag } from "lucide-react";
import { SUB_CATEGORIES } from "@/lib/express";
import { subCategoryIconSrc } from "@/lib/subcategory-icons";

/**
 * Category dropdown with a sub-category chip strip underneath.
 * Shared by the public /search route and the dashboard discover view so both
 * show categories and sub-categories the same way.
 */
export default function CategorySelect({
  options,
  counts,
  active,
  activeSubcategory,
  onSelect,
  compact = false,
  align = "center",
  placeholder = "Select category",
}: {
  options: readonly string[];
  counts?: Record<string, number>;
  active: string;
  activeSubcategory: string;
  onSelect: (category: string, subcategory: string) => void;
  /** Denser type scale for the dashboard panel. */
  compact?: boolean;
  align?: "center" | "start";
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const subs = active ? SUB_CATEGORIES[active] ?? [] : [];

  // Close the panel on an outside click or Escape.
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const countFor = (name: string) => counts?.[name] ?? 0;

  const label = active || placeholder;

  return (
    <div
      className={`flex flex-col ${
        compact
          ? "mt-0"
          : `mt-6 items-center sm:mt-7 ${align === "start" ? "items-start" : ""}`
      }`}
    >
      <div ref={rootRef} className="relative w-full max-w-[440px]">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`flex w-full items-center justify-center gap-2 rounded-full border px-5 font-semibold transition ${
            compact
              ? "h-[42px] text-[13px]"
              : "h-[46px] text-[13px] sm:h-[48px] sm:text-[14px]"
          } ${
            open || active
              ? "border-[#111111] bg-[#111111] text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
              : "border-[#DDDEE1] bg-white text-[#303030] hover:border-[#111111]"
          }`}
        >
          <span className="truncate">{label}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {open ? (
          <div
            role="listbox"
            aria-label="Browse categories"
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-[14px] border border-[#E4E5E7] bg-white text-left shadow-[0_18px_45px_rgba(0,0,0,0.14)]"
          >
            <div className="max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain p-1.5">
              {options.map((name) => {
                const isActive = active === name;

                return (
                  <button
                    key={name}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      onSelect(name, "");
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2.5 text-[13px] transition hover:bg-[#F5F5F5] ${
                      isActive
                        ? "font-bold text-[#111111]"
                        : "font-semibold text-[#303030]"
                    }`}
                  >
                    <span className="truncate">{name}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {countFor(name) > 0 ? (
                        <span className="text-[11px] font-medium text-[#95979D]">
                          {countFor(name)}
                        </span>
                      ) : null}
                      {isActive ? <Check className="h-4 w-4 text-[#14A800]" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Sub-categories of the selected category, as a scrollable chip strip. */}
      {subs.length > 0 ? (
        <div
          className={
            compact ? "mt-3 w-full" : "mt-4 w-full max-w-[1100px] sm:mt-5"
          }
        >
          <div
            role="group"
            aria-label={`${active} sub-categories`}
            className={`flex gap-2.5 ${
              compact
                ? "flex-wrap"
                : "overflow-x-auto pb-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:justify-center md:overflow-visible md:pb-0"
            }`}
          >
            {subs.map((sub) => {
              const iconSrc = subCategoryIconSrc(active, sub);
              const subActive = activeSubcategory === sub;

              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => onSelect(active, subActive ? "" : sub)}
                  aria-pressed={subActive}
                  className={`inline-flex shrink-0 items-center rounded-full border font-medium transition ${
                    compact
                      ? "gap-1.5 px-3 py-1.5 text-[12px]"
                      : "gap-2 px-4 py-2 text-[14px] md:gap-2.5 md:px-5 md:py-2.5 md:text-[16px]"
                  } ${
                    subActive
                      ? "border-[#111111] bg-[#111111] text-white"
                      : "border-[#E4E5E7] bg-white text-[#62646A] hover:border-[#111111] hover:text-[#111111]"
                  }`}
                >
                  {iconSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iconSrc}
                      alt=""
                      aria-hidden="true"
                      className={`shrink-0 rounded-[8px] object-contain ${
                        compact ? "h-6 w-6" : "h-8 w-8 md:h-9 md:w-9"
                      }`}
                    />
                  ) : (
                    <Tag className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap">{sub}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
