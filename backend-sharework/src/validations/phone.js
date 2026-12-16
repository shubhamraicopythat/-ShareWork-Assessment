import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

export const DEFAULT_PHONE_COUNTRY = 'IN';

export const COMPANY_SIZES = Object.freeze([
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+',
]);

const PHONE_INVALID = 'Enter a valid phone number.';

export const normalizePhone = (input, defaultCountry = DEFAULT_PHONE_COUNTRY) => {
  const raw = String(input ?? '').trim();
  if (!raw) {
    return { ok: false, empty: true, message: 'Phone is required.' };
  }

  const country = /^[A-Za-z]{2}$/.test(String(defaultCountry || ''))
    ? String(defaultCountry).toUpperCase()
    : DEFAULT_PHONE_COUNTRY;
  const parsed = raw.startsWith('+')
    ? parsePhoneNumberFromString(raw)
    : parsePhoneNumberFromString(raw, country);

  if (!parsed || !parsed.isValid()) {
    return { ok: false, empty: false, message: PHONE_INVALID };
  }

  return {
    ok: true,
    e164: parsed.number,
    nationalNumber: parsed.nationalNumber,
    country: parsed.country,
    countryCallingCode: String(parsed.countryCallingCode),
  };
};

// Lookup values cover the canonical E.164 form and the digit shapes this product
// previously stored (national digits, a leading 0, and a 91 prefix for India).
export const phoneLookupValues = (input, defaultCountry = DEFAULT_PHONE_COUNTRY) => {
  const normalized = normalizePhone(input, defaultCountry);
  if (!normalized.ok) {
    return [];
  }

  const { e164, nationalNumber, country, countryCallingCode } = normalized;
  const values = new Set([
    e164,
    nationalNumber,
    e164.replace(/\D/g, ''),
    `+${countryCallingCode} ${nationalNumber}`,
    `+${countryCallingCode}-${nationalNumber}`,
    `(+${countryCallingCode}) ${nationalNumber}`,
    `+${countryCallingCode} (${nationalNumber})`,
  ]);
  if (country === 'IN' && nationalNumber.length === 10) {
    const grouped = `${nationalNumber.slice(0, 5)} ${nationalNumber.slice(5)}`;
    values.add(`0${nationalNumber}`);
    values.add(`${countryCallingCode}${nationalNumber}`);
    values.add(`0${countryCallingCode}${nationalNumber}`);
    values.add(grouped);
    values.add(`+${countryCallingCode} ${grouped}`);
    values.add(`+${countryCallingCode}-${grouped}`);
  }
  return [...values];
};
