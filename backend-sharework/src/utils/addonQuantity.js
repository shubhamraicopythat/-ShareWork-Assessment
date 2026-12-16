/** Price units that describe a countable item, so more than one can be requested. */
const COUNTABLE_UNITS = Object.freeze([
  'post',
  'reel',
  'carousel',
  'pack',
  'employee',
  'candidate',
  'session',
  'request',
]);

/**
 * Add-ons that repeat in units can be requested in multiples. One-off setups
 * (WhatsApp integration, blog setup, speed optimization, booking system, …) are
 * always a single quantity, so the agreement cannot bill them twice.
 */
export const addonAllowsQuantity = (addon) => {
  const unit = String(addon?.priceUnit ?? 'one-time').toLowerCase();
  if (COUNTABLE_UNITS.includes(unit)) {
    return true;
  }
  return /^(extra|additional)\b/i.test(String(addon?.name ?? '').trim());
};
