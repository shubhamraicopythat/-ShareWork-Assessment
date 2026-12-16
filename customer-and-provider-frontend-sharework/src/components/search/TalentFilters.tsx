"use client";

import { SlidersHorizontal, X } from "lucide-react";
import {
  TALENT_AVAILABILITY_STATUSES,
  TALENT_EMPLOYMENT_PREFERENCES,
} from "@/lib/express";
import type { TalentFilters as TalentFilterValues } from "@/lib/search";

const EXPERIENCE_OPTIONS = [
  { value: "", label: "Any experience" },
  { value: "0", label: "Fresher (0+ years)" },
  { value: "1", label: "1+ years" },
  { value: "3", label: "3+ years" },
  { value: "5", label: "5+ years" },
  { value: "8", label: "8+ years" },
];

const fieldClass =
  "h-10 w-full rounded-[8px] border border-[#E4E5E7] bg-white px-3 text-[12.5px] text-[#222325] outline-none transition focus:border-[#222325]";

export default function TalentFilters({
  value,
  onChange,
}: {
  value: TalentFilterValues;
  onChange: (next: TalentFilterValues) => void;
}) {
  const active = Boolean(
    value.minExperience || value.location?.trim() || value.employment || value.availability,
  );

  return (
    <div className="mt-4 rounded-xl border border-[#E9E9EC] bg-white p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#3F4145]">
          <SlidersHorizontal size={14} aria-hidden="true" />
          Filter candidates
        </div>
        {active ? (
          <button
            type="button"
            onClick={() => onChange({})}
            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#62646A] hover:text-[#111827]"
          >
            <X size={12} aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#95979D]">
            Experience
          </span>
          <select
            value={value.minExperience ?? ""}
            onChange={(e) => onChange({ ...value, minExperience: e.target.value })}
            className={fieldClass}
          >
            {EXPERIENCE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#95979D]">
            Location
          </span>
          <input
            value={value.location ?? ""}
            onChange={(e) => onChange({ ...value, location: e.target.value })}
            placeholder="City or country"
            maxLength={60}
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#95979D]">
            Employment
          </span>
          <select
            value={value.employment ?? ""}
            onChange={(e) => onChange({ ...value, employment: e.target.value })}
            className={fieldClass}
          >
            <option value="">Any preference</option>
            {TALENT_EMPLOYMENT_PREFERENCES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#95979D]">
            Availability
          </span>
          <select
            value={value.availability ?? ""}
            onChange={(e) => onChange({ ...value, availability: e.target.value })}
            className={fieldClass}
          >
            <option value="">Any availability</option>
            {TALENT_AVAILABILITY_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
