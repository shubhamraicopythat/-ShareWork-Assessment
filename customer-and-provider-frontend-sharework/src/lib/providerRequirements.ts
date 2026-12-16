/**
 * Which extra profile fields a provider must supply, per category.
 * Keep in sync with backend-sharework/src/constants/providerRequirements.js.
 */
export const TALENT_SIGNUP_CATEGORY = "Hire Tech Talent";
export const INFLUENCER_SIGNUP_CATEGORY = "Influencers Marketing";

export const PORTFOLIO_CATEGORIES: readonly string[] = [
  "Website Development",
  "Mobile App Development",
  "UI/UX Design",
  "AI Chatbots",
  "Custom AI Products",
  "Smart AI Integrations",
  "Graphic Design",
  "Video Editing",
];

export const GITHUB_CATEGORIES: readonly string[] = [
  "Website Development",
  "Mobile App Development",
  "AI Chatbots",
  "Custom AI Products",
  "Smart AI Integrations",
];

export type ProviderCategoryRequirements = {
  isTalent: boolean;
  isInfluencer: boolean;
  requiresPortfolio: boolean;
  requiresGithub: boolean;
  requiresPricing: boolean;
};

/** Requirements for a provider offering several categories at once (mirrors the backend). */
export function providerCategoriesRequirements(
  categories: readonly string[],
): ProviderCategoryRequirements {
  const picked = categories.map((item) => String(item ?? "").trim()).filter(Boolean);
  const isTalent = picked.includes(TALENT_SIGNUP_CATEGORY);
  const isInfluencer = picked.includes(INFLUENCER_SIGNUP_CATEGORY);
  return {
    isTalent,
    isInfluencer,
    requiresPortfolio: picked.some((category) => PORTFOLIO_CATEGORIES.includes(category)),
    requiresGithub: picked.some((category) => GITHUB_CATEGORIES.includes(category)),
    requiresPricing: !isTalent,
  };
}

export function providerCategoryRequirements(category: string): ProviderCategoryRequirements {
  return providerCategoriesRequirements([category]);
}
