"use client";

import { useMemo } from "react";
import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/max";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";

const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

const controlClass =
  "box-border h-12 min-w-0 max-w-full rounded-lg border border-zinc-200 bg-white px-3 text-[14px] text-zinc-900 outline-none transition-all focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/5";

export default function PhoneField({
  country,
  onCountry,
  value,
  onValue,
  error,
  disabled,
  onBlur,
}: {
  country: CountryCode;
  onCountry: (country: CountryCode) => void;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  disabled?: boolean;
  onBlur?: () => void;
}) {
  const options = useMemo(
    () =>
      getCountries()
        .map((code) => ({
          code,
          name: regionNames?.of(code) || code,
          calling: getCountryCallingCode(code),
        }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    [],
  );

  const border = error ? " border-red-500 focus:border-red-500 focus:ring-red-500/20" : "";
  const selected = options.find((option) => option.code === country);
  const selectedLabel = selected ? `(+${selected.calling}) ${selected.name}` : country;

  return (
    <div className="w-full min-w-0 max-w-full">
      <div className="flex w-full min-w-0 max-w-full items-stretch gap-2">
        <div className="relative box-border h-12 w-max min-w-0 max-w-[min(11.5rem,58%)] shrink-0">
          <span aria-hidden="true" className="invisible block h-12 whitespace-nowrap px-3 text-[14px] leading-[3rem]">
            {selectedLabel}
          </span>
          <select
            name="phone-country"
            aria-label="Country calling code"
            disabled={disabled}
            value={country}
            onChange={(event) => onCountry(event.target.value as CountryCode)}
            title={selectedLabel}
            className={`${controlClass} absolute inset-0 w-full cursor-pointer appearance-none${border}`}
          >
            {options.map((option) => (
              <option key={option.code} value={option.code}>
                (+{option.calling}) {option.name}
              </option>
            ))}
          </select>
        </div>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          disabled={disabled}
          value={value}
          placeholder={country === DEFAULT_PHONE_COUNTRY ? "98765 43210" : "Phone number"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "signup-phone-error" : undefined}
          onBlur={onBlur}
          onChange={(event) => onValue(event.target.value.replace(/[^\d+\s()-]/g, "").slice(0, 20))}
          className={`${controlClass} w-auto flex-1 basis-0 placeholder:text-zinc-400${border}`}
        />
      </div>
      {error ? (
        <p id="signup-phone-error" role="alert" className="mt-1.5 min-w-0 break-words text-[12px] text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
