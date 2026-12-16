export const GIG_PACKAGE_NAMES = Object.freeze(['Fixed price']);

/**
 * Base price per category ("Starts from"). Only the Fixed price package exists:
 * Fixed price = base. The key order below is the display order of categories
 * across the whole product, and follows the ShareWork pricing guide.
 */
export const CATEGORY_BASE_PRICES = Object.freeze({
  // Build & Support
  'Website Development': 2999,
  'Mobile App Development': 9999,
  'UI/UX Design': 1999,
  'Instant Tech Support': 499,
  'Managed Tech Operations': 14999,
  'QA Services': 2999,
  // AI & Security
  'AI Chatbots': 2999,
  'Custom AI Products': 1999,
  'Smart AI Integrations': 1499,
  'Cloud Services': 1999,
  'Cyber & Tech Security': 2999,
  'Data Analytics & Research': 9999,
  // Hire Talent & Creative
  'CTO & Tech Co-founder': 499,
  'Hire Tech Talent': 4999,
  'Hourly Tech Talent': 499,
  'Video Editing': 299,
  'Graphic Design': 199,
  'Emerging Technologies': 12999,
  // Marketing & Growth
  'SEO & Analytics': 3999,
  'Social Media Account Management': 9999,
  'Instagram & Facebook Marketing': 1499,
  'Google & Meta Ads Management': 4999,
  'LinkedIn Marketing': 1499,
  'Influencers Marketing': 2499,
});

/**
 * Categories quoted as a range: the provider sets their own price inside it
 * instead of inheriting one fixed starting price.
 */
export const CATEGORY_PRICE_RANGES = Object.freeze({
  'Influencers Marketing': Object.freeze({ min: 2499, max: 100000 }),
});

/** The only category billed at the provider's own hourly rate. */
export const HOURLY_PRICING_CATEGORY = 'Hourly Tech Talent';

export function priceRangeForCategory(category) {
  return CATEGORY_PRICE_RANGES[category] ?? null;
}

/**
 * What the starts-from price covers, straight from the pricing guide. Shown on
 * category cards so the price and its baseline deliverable always agree.
 */
export const CATEGORY_STARTER_SCOPES = Object.freeze({
  'Website Development': '5-page website',
  'Mobile App Development': '5-screen Android / Flutter app',
  'UI/UX Design': '5 screens (website or app)',
  'Cloud Services': 'Cloud setup',
  'Cyber & Tech Security': 'Website security scan',
  'AI Chatbots': 'Website FAQ bot',
  'Custom AI Products': 'AI prototype',
  'Smart AI Integrations': 'AI assistant on an existing site or app',
  'Instant Tech Support': '30-minute fix',
  'Hourly Tech Talent': 'Hourly bug fixes and feature work',
  'Managed Tech Operations': 'Monthly managed tech',
  'CTO & Tech Co-founder': 'Consultation call',
  'SEO & Analytics': 'SEO audit + setup',
  'Social Media Account Management': '30 posts / 30 days, all handles',
  'Instagram & Facebook Marketing': 'Profile + content',
  'Google & Meta Ads Management': 'Monthly account management',
  'LinkedIn Marketing': 'Profile optimization',
  'Video Editing': 'Quick edit (up to 30 sec)',
  'Graphic Design': '1 social media post',
  'QA Services': 'Manual testing',
  'Data Analytics & Research': 'Data analysis',
  'Emerging Technologies': 'Blockchain / Web3 / IoT / AR VR',
  'Influencers Marketing': 'Influencer campaign',
  'Hire Tech Talent': 'Monthly salary role',
});

export const SERVICE_CATEGORIES = Object.freeze(Object.keys(CATEGORY_BASE_PRICES));

export function packagesForCategory(category) {
  const base = CATEGORY_BASE_PRICES[category] ?? 1999;
  return {
    'Fixed price': base,
  };
}

/** Provider "starting at" price: the fixed base price of their primary category. */
export function startingPriceForCategory(category) {
  return packagesForCategory(category)['Fixed price'];
}

/** Sorted Basic/Standard/Premium prices for a category (falls back to default tiers). */
export function packagePricesForCategory(category) {
  return Object.values(packagesForCategory(category)).sort((a, b) => a - b);
}

/** Every valid price for agreements, packages and escrow funding: the per-category package tiers. */
export const ALL_PACKAGE_PRICES = Object.freeze(
    [...new Set(Object.values(CATEGORY_BASE_PRICES).map((base) => base))].sort(
    (a, b) => a - b,
  ),
);

/** Fallback fixed tiers for unknown categories (base 1999); prefer packagesForCategory */
export const GIG_PACKAGE_TIERS = Object.freeze({
  'Fixed price': 1999,
});

export const GIG_PACKAGE_PRICES = Object.freeze(Object.values(GIG_PACKAGE_TIERS));

export const GIG_PACKAGE_COUNT = GIG_PACKAGE_NAMES.length;
