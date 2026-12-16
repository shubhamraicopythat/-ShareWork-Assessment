/**
 * Sub-categories offered as selectable chips for each service category.
 * Providers pick from these (or add their own) on the profile form.
 * Keep in sync with SUB_CATEGORIES in the customer/provider frontend (src/lib/express.ts).
 */
export const MAX_SUB_CATEGORIES = 10;
export const MAX_SUB_CATEGORY_LENGTH = 30;

export const SUB_CATEGORIES = Object.freeze({
  'Website Development': [
    'Landing Page', 'Business Website', 'WordPress/CMS', 'E-commerce', 'Custom Web App',
  ],
  'Mobile App Development': [
    'Flutter App', 'Android App', 'iOS App', 'MVP Build', 'API Integration',
  ],
  'UI/UX Design': [
    'Website UI', 'Mobile App UI', 'Wireframes', 'Clickable Prototype', 'Design System',
  ],
  'Cloud Services': [
    'Cloud Setup', 'Website Deployment', 'SSL Setup', 'CI/CD', 'Cloud Migration', 'Cost Optimization',
  ],
  'Cyber & Tech Security': [
    'Security Scan', 'SSL + Firewall', 'Malware Removal', 'Vulnerability Assessment', 'Penetration Testing',
  ],
  'AI Chatbots': [
    'Website Bot', 'WhatsApp Bot', 'Lead/Booking Bot', 'Support Bot', 'Voice Bot',
  ],
  'Custom AI Products': [
    'AI Prototype', 'AI Content Tool', 'AI Document Reader', 'AI for Website', 'Custom AI SaaS',
  ],
  'Smart AI Integrations': [
    'AI Assistant', 'AI Auto-reply', 'AI Search', 'AI Image Generation', 'Workflow Automation',
  ],
  'Instant Tech Support': [
    'Quick Fix', 'Website Bug', 'Email/Domain Issue', 'Software Setup', 'Site Down',
  ],
  'Managed Tech Operations': [
    'Website & App Management', 'Server', 'Cloud & Hosting', 'Security & Backups',
    'Bug Fixes & Support', 'Monthly Tech Reports',
  ],
  'Hourly Tech Talent': [
    'Bug Fixes', 'Speed Boost', 'API Integration', 'Code Review', 'New Feature',
  ],
  'CTO & Tech Co-founder': [
    'Tech Strategy', 'Architecture', 'Hiring Guidance', 'Roadmap', 'Tech Leadership',
  ],
  'SEO & Analytics': [
    'SEO Audit', 'Keywords', 'GA4 Setup', 'Google Business Profile', 'Reports',
  ],
  'Social Media Account Management': [
    'All Handles', 'Daily Instagram Post/Video', 'Content Calendar',
    'Community Management', 'Whole',
  ],
  'Instagram & Facebook Marketing': [
    'Content', 'Reels & Stories', 'Profile Optimization', 'Growth Reports',
  ],
  'Google & Meta Ads Management': [
    'Google Search & Display Ads', 'Meta Campaigns', 'Audience Targeting',
    'Conversion Tracking', 'Monthly Reports',
  ],
  'LinkedIn Marketing': [
    'Profile', 'Company Page', 'Posts', 'LinkedIn Ads', 'Lead-gen',
  ],
  'Video Editing': [
    'Reels', 'Short-form Edits', 'YouTube Videos', 'Subtitles', 'Motion Graphics',
    'Colour & Sound',
  ],
  'Graphic Design': [
    'Social Media Posts', 'Logo', 'Posters & Flyers', 'Banners', 'Business Cards',
    'Brochures', 'Brand Kit', 'Packaging',
  ],
  'QA Services': [
    'Manual Testing', 'Automation', 'API Testing', 'App Testing',
  ],
  'Data Analytics & Research': [
    'Data Cleaning', 'Market Research', 'Dashboards', 'Reports',
  ],
  'Emerging Technologies': [
    'Blockchain', 'Web3', 'IoT', 'AR/VR', 'Custom scope',
  ],
  'Influencers Marketing': [
    'Instagram', 'YouTube', 'LinkedIn', 'Nano', 'Micro', 'Macro', 'Mega', 'Barter',
  ],
  'Hire Tech Talent': [
    'Developer', 'Designer', 'AI Engineer', 'DevOps', 'QA', 'Data Analyst',
  ],
});

export function subCategoriesFor(category) {
  return SUB_CATEGORIES[category] ?? [];
}

/** Trim, de-duplicate (case-insensitive), cap length and count. */
export function normalizeSubCategories(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const value = String(item ?? '').trim().slice(0, MAX_SUB_CATEGORY_LENGTH);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= MAX_SUB_CATEGORIES) break;
  }
  return out;
}
