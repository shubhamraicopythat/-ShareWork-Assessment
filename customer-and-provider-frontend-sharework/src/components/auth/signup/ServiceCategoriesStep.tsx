"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { GIG_CATEGORIES, MAX_SUB_CATEGORIES, SUB_CATEGORIES } from "@/lib/express";
import { categoryIconSrc } from "@/lib/category-icons";
import { subCategoryIconSrc } from "@/lib/subcategory-icons";

const inputClass =
  "h-11 w-full rounded-xl border border-[#E4E5E7] bg-white px-3.5 text-[13.5px] text-[#222325] outline-none placeholder:text-[#A0A0A5] transition focus:border-[#222325] focus:ring-2 focus:ring-[#222325]/5";

/**
 * Provider step 2. Uses the same category names and icon art as the landing
 * page cards, as a single-select grid instead of a dropdown. A provider
 * offers exactly one service.
 */
export default function ServiceCategoriesStep({
  selected,
  subCategories,
  errors,
  onToggle,
  onToggleSub,
  onAddSub,
}: {
  selected: string[];
  subCategories: string[];
  errors: { category?: string; subCategories?: string };
  onToggle: (category: string) => void;
  onToggleSub: (value: string) => void;
  onAddSub: (value: string) => void;
}) {
  const [subInput, setSubInput] = useState("");

  const suggestions = SUB_CATEGORIES[selected[0]] ?? [];
  const customSubs = subCategories.filter((value) => !suggestions.includes(value));
  const chips = [...suggestions, ...customSubs];

  const addCustom = () => {
    const value = subInput.trim().slice(0, 30);
    if (value) onAddSub(value);
    setSubInput("");
  };

  return (
    <div className="space-y-7">
      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[12px] font-semibold text-[#222325]">
            Service category
          </span>
          <span className="text-[11px] text-[#929292]">
            {selected.length ? "1 selected" : "Choose one"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {GIG_CATEGORIES.map((category) => {
            const on = selected.includes(category);
            const iconSrc = categoryIconSrc(category);
            return (
              <button
                key={category}
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(category)}
                className={`group relative flex min-h-[118px] flex-col items-center justify-center gap-2.5 rounded-2xl border p-3 text-center transition duration-200 ${
                  on
                    ? "border-[#E11D25] bg-[#FDE9EA] shadow-[0_8px_22px_rgba(185,28,28,0.12)]"
                    : "border-[#E4E5E7] bg-white hover:-translate-y-0.5 hover:border-[#C41820]/60 hover:bg-[#FDE9EA]/40"
                }`}
              >
                <span
                  className={`flex h-[54px] w-[54px] items-center justify-center rounded-xl transition ${
                    on ? "bg-white" : "bg-[#F5F5F6] group-hover:bg-white"
                  }`}
                >
                  {iconSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={iconSrc} alt={`${category} services`} className="h-[42px] w-[42px] object-contain" />
                  ) : (
                    <span className="text-[18px] font-bold text-[#222325]">
                      {category.slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="text-[12.5px] font-semibold leading-tight tracking-[-0.01em] text-[#222325]">
                  {category}
                </span>
                {on ? (
                  <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D25] text-white">
                    <Check size={12} strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {errors.category ? (
          <p role="alert" className="mt-2.5 text-[12px] text-red-600">
            {errors.category}
          </p>
        ) : null}
      </div>

      {selected.length > 0 ? (
        <div className="rounded-2xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
          <div className="mb-1 text-[12px] font-semibold text-[#222325]">
            Specialities
          </div>
          <p className="mb-3 text-[11.5px] leading-snug text-[#62646A]">
            Pick the sub-categories you work in. At least one is required.
          </p>
          <div className="flex flex-wrap gap-2">
            {chips.map((value) => {
              const on = subCategories.includes(value);
              const iconSrc = subCategoryIconSrc(selected[0], value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleSub(value)}
                  className={`inline-flex items-center gap-1.5 rounded-full border py-1.5 pl-1.5 pr-3 text-[12px] transition ${
                    on
                      ? "border-[#222325] bg-[#222325] text-white"
                      : "border-[#D9D9DE] bg-white text-[#444] hover:border-[#222325]/50"
                  }`}
                >
                  {iconSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iconSrc}
                      alt=""
                      aria-hidden="true"
                      className="h-6 w-6 shrink-0 rounded-[6px] object-contain"
                    />
                  ) : null}
                  {value}
                  {on ? <X size={11} strokeWidth={2.5} /> : null}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={subInput}
              onChange={(event) => setSubInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCustom();
                }
              }}
              maxLength={30}
              placeholder="Add your own speciality"
              className={`${inputClass} min-w-0 flex-1`}
            />
            <button
              type="button"
              onClick={addCustom}
              className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-[#D9D9DE] bg-white px-3.5 text-[12px] font-semibold text-[#222325] transition hover:bg-[#F5F5F6]"
            >
              <Plus size={13} /> Add
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[#929292]">
            {subCategories.length} selected · up to {MAX_SUB_CATEGORIES}
          </p>
          {errors.subCategories ? (
            <p role="alert" className="mt-1.5 text-[12px] text-red-600">
              {errors.subCategories}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
