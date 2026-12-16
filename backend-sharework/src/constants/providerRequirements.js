import { TALENT_CATEGORY } from './talent.js';

/**
 * Categories where a portfolio link is part of what the provider must show at
 * signup. Work that is sold on visible output (sites, apps, designs, AI work)
 * needs one; operations, SEO, social and interim-CTO work does not.
 */
export const PORTFOLIO_CATEGORIES = Object.freeze([
  'Website Development',
  'Mobile App Development',
  'UI/UX Design',
  'AI Chatbots',
  'Custom AI Products',
  'Smart AI Integrations',
  'Graphic Design',
  'Video Editing',
]);

/** Categories where a public code profile is expected alongside the portfolio. */
export const GITHUB_CATEGORIES = Object.freeze([
  'Website Development',
  'Mobile App Development',
  'AI Chatbots',
  'Custom AI Products',
  'Smart AI Integrations',
]);

/**
 * Which extra fields a provider profile needs for the categories it picked.
 * Keep in sync with the customer/provider frontend's lib/providerRequirements.ts.
 */
export const providerCategoryRequirements = (categories = []) => {
  const picked = (Array.isArray(categories) ? categories : [])
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
  const isTalent = picked.includes(TALENT_CATEGORY);

  return {
    isTalent,
    requiresPortfolio: picked.some((category) => PORTFOLIO_CATEGORIES.includes(category)),
    requiresGithub: picked.some((category) => GITHUB_CATEGORIES.includes(category)),
    // Talent profiles are listed for hire and never carry service pricing.
    requiresPricing: !isTalent,
  };
};

export default providerCategoryRequirements;
