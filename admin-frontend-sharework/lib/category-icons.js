/** Category icon art served from /public/categories, keyed by category name. */
export const CATEGORY_ICON_SRC = {
  "Website Development": "/categories/1.png",
  "Mobile App Development": "/categories/2.png",
  "UI/UX Design": "/categories/3.png",
  "Cloud Services": "/categories/cloud-devops.svg",
  "Cyber & Tech Security": "/categories/cyber-security.svg",
  "AI Chatbots": "/categories/4.png",
  "Custom AI Products": "/categories/4.png",
  "Smart AI Integrations": "/categories/4.png",
  "Instant Tech Support": "/categories/instant-support.svg",
  "Managed Tech Operations": "/categories/6.png",
  "Hourly Tech Talent": "/categories/12.png",
  "CTO & Tech Co-founder": "/categories/10.png",
  "SEO & Analytics": "/categories/5.png",
  "Social Media Account Management": "/categories/7.png",
  "Instagram & Facebook Marketing": "/categories/14.png",
  "Google & Meta Ads Management": "/categories/google-meta-ads.svg",
  "LinkedIn Marketing": "/categories/13.png",
  "Video Editing": "/categories/video-editing.svg",
  "Graphic Design": "/categories/3.png",
  "QA Services": "/categories/qa-services.svg",
  "Data Analytics & Research": "/categories/8.png",
  "Emerging Technologies": "/categories/emerging-tech.svg",
  "Influencers Marketing": "/categories/15.png",
  "Hire Tech Talent": "/categories/11.png",
};

/** Old category names still stored on rows that were not migrated yet. */
const RENAMED_CATEGORY_ART = {
  Website: "/categories/1.png",
  App: "/categories/2.png",
  "AI/ML": "/categories/4.png",
  "AI/ML Development": "/categories/4.png",
  "Video Editor": "/categories/video-editing.svg",
  "Video Editing & Graphic Designing": "/categories/video-editing.svg",
  "Entire IT Management": "/categories/8.png",
  "Instagram Marketing": "/categories/14.png",
  "Instagram/Facebook Marketing": "/categories/14.png",
  "Social Media Management": "/categories/7.png",
  "Cloud & DevOps Services": "/categories/cloud-devops.svg",
  "Cyber Security & IT Security": "/categories/cyber-security.svg",
  "Data Analytics and Research": "/categories/8.png",
};

/** Public URL of a category's icon, or null when it has no art yet (fall back to an emoji). */
export function categoryIconSrc(category) {
  return CATEGORY_ICON_SRC[category] ?? RENAMED_CATEGORY_ART[category] ?? null;
}
