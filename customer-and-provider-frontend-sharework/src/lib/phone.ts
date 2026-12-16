import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

export const DEFAULT_PHONE_COUNTRY = "IN" as const;

export type PhoneResult =
  | { ok: true; e164: string; country?: CountryCode }
  | { ok: false; empty: boolean; message: string };

export function normalizePhone(input: string, defaultCountry: CountryCode = DEFAULT_PHONE_COUNTRY): PhoneResult {
  const raw = input.trim();
  if (!raw) return { ok: false, empty: true, message: "Phone is required." };

  const parsed = raw.startsWith("+")
    ? parsePhoneNumberFromString(raw)
    : parsePhoneNumberFromString(raw, defaultCountry);

  if (!parsed?.isValid()) {
    return { ok: false, empty: false, message: "Enter a valid phone number." };
  }

  return { ok: true, e164: parsed.number, country: parsed.country };
}
