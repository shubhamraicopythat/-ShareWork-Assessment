export type OnlineStatus = "online" | "offline" | "busy";

export type ExpressUser = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: "customer" | "provider" | "admin";
  avatar?: string;
  isVerified?: boolean;
  isOnline?: boolean;
  providerApprovalStatus?: "pending" | "approved" | "rejected";
  providerRejectionReason?: string;
  createdAt?: string;
};

export type ExpressWeeklyDay = {
  day: string;
  enabled: boolean;
  start?: string;
  end?: string;
};

export type ExpressCertification = { name: string; issuer?: string; year?: string };

export type ExpressEducation = { degree: string; institution?: string; year?: string };

/** Optional work history shown on a Hire Tech Talent candidate profile. */
export type ExpressExperience = {
  role: string;
  company?: string;
  period?: string;
  description?: string;
};

/** Engagement pricing. Project pricing is the existing model; hourly is optional. */
export type ExpressHourlyPricing = {
  enabled?: boolean;
  rate?: number;
  currency?: string;
};

/** The existing recruitment category; it is not a service-pricing category. */
export const TALENT_CATEGORY = "Hire Tech Talent";

export const TALENT_EMPLOYMENT_PREFERENCES = [
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
] as const;

export const TALENT_AVAILABILITY_STATUSES = [
  "Available Immediately",
  "Currently Employed",
  "Notice Period",
] as const;

export type ExpressTalentResume = {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt?: string | null;
};

export type ExpressInfluencerPlatform = {
  platform: string;
  handle: string;
  followers: number;
};

export type ExpressInfluencerPricing = {
  post: number;
  reel: number;
  story: number;
  ugc: number;
  live: number;
};

export type ExpressInfluencerProfile = {
  enabled?: boolean;
  platforms?: ExpressInfluencerPlatform[];
  niche?: string[];
  pricing?: ExpressInfluencerPricing;
  barter?: boolean;
  barterPreferences?: string;
  engagementRate?: number;
  avgReelViews?: number;
  brandCollaborations?: string;
};

export type ExpressTalentFields = {
  yearsOfExperience?: number | null;
  employmentPreference?: string;
  availabilityStatus?: string;
  expectedSalary?: number | null;
  portfolioUrl?: string;
  githubUrl?: string;
};

export function isTalentProfile(value?: { categories?: string[] } | null) {
  return Boolean(value?.categories?.includes(TALENT_CATEGORY));
}

/** The platform's settlement currency. Display conversion happens in `formatMoney`. */
export const PLATFORM_CURRENCY = "INR";

/** True only when a provider actually offers hourly hiring at a usable rate. */
export function hasHourlyRate(pricing?: ExpressHourlyPricing | null) {
  return Boolean(pricing?.enabled) && Number(pricing?.rate) > 0;
}

export type ExpressProviderProfile = {
  id?: string;
  userId?: string;
  title?: string;
  location?: string;
  bio?: string;
  skills?: string[];
  certifications?: ExpressCertification[];
  education?: ExpressEducation[];
  experience?: ExpressExperience[];
  categories?: string[];
  subCategories?: string[];
  rating?: number;
  reviewsCount?: number;
  completedProjects?: number;
  portfolioProjects?: number;
  totalEarnings?: number;
  responseTime?: number;
  languages?: string[];
  experienceLevel?: string;
  startingPrice?: number;
  hourlyPricing?: ExpressHourlyPricing;
  projectPricingEnabled?: boolean;
  isAvailable?: boolean;
  country?: string;
  companyName?: string;
  totalSpent?: number;
  projectsCount?: number;
  yearsOfExperience?: number | null;
  employmentPreference?: string;
  availabilityStatus?: string;
  expectedSalary?: number | null;
  portfolioUrl?: string;
  githubUrl?: string;
  aiSkills?: string[];
  startupReady?: boolean;
  laidOff?: boolean;
  currentCompany?: string;
  currentDesignation?: string;
  pastCompanies?: string[];
  noticePeriod?: string;
  workMode?: string;
  preferredCities?: string[];
  openToRelocate?: boolean;
  influencer?: ExpressInfluencerProfile;
  resume?: ExpressTalentResume | null;
  resumeAvailable?: boolean;
  availability?: {
    onlineStatus?: OnlineStatus;
    weeklySchedule?: ExpressWeeklyDay[];
    vacationMode?: { enabled: boolean };
  } | null;
  portfolio?: Array<{ title?: string; images?: string[]; link?: string; description?: string }>;
  onlineStatus?: OnlineStatus;
};

export type DiscoveryProvider = {
  id: string;
  name: string;
  avatar?: string;
  isVerified?: boolean;
  title?: string;
  location?: string;
  bio?: string;
  skills?: string[];
  categories?: string[];
  subCategories?: string[];
  rating?: number;
  reviewsCount?: number;
  totalEarnings?: number;
  portfolioProjects?: number;
  startingPrice?: number;
  hourlyPricing?: ExpressHourlyPricing;
  projectPricingEnabled?: boolean;
  onlineStatus?: OnlineStatus;
  experienceLevel?: string;
  languages?: string[];
  education?: ExpressEducation[];
  certifications?: ExpressCertification[];
  portfolio?: Array<{ title?: string; images?: string[]; link?: string; description?: string }>;
  responseTime?: number;
  completedProjects?: number;
  memberSince?: string | null;
  yearsOfExperience?: number | null;
  employmentPreference?: string;
  availabilityStatus?: string;
  expectedSalary?: number | null;
  portfolioUrl?: string;
  githubUrl?: string;
  aiSkills?: string[];
  startupReady?: boolean;
  laidOff?: boolean;
  noticePeriod?: string;
  workMode?: string;
  preferredCities?: string[];
  openToRelocate?: boolean;
  influencer?: ExpressInfluencerProfile;
  experience?: ExpressExperience[];
  resumeAvailable?: boolean;
  /** Active services, included on the public profile endpoint. */
  gigs?: ExpressGig[];
};

export type ExpressHourlyTimeEntry = {
  id: string;
  hours: number;
  note?: string;
  workedOn?: string | null;
  status: "pending" | "approved" | "rejected";
  submittedAt?: string | null;
  decidedAt?: string | null;
};

export type ExpressHourlyHiringRequest = {
  id: string;
  providerId: string;
  customerId: string;
  conversationId?: string | null;
  engagementType: "hourly";
  /** Snapshot of the provider's rate when the request was created. */
  hourlyRate: number;
  currency: string;
  estimatedHours: number;
  estimatedTotal: number;
  workDescription: string;
  expectedDuration: string;
  status: "pending" | "accepted" | "rejected" | "cancelled" | "completed";
  providerName?: string;
  providerAvatar?: string;
  customerName?: string;
  customerAvatar?: string;
  timeEntries?: ExpressHourlyTimeEntry[];
  approvedHours?: number;
  submittedHours?: number;
  respondedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ExpressGigPackage = {
  name: string;
  description?: string;
  fixedPrice: number;
  deliveryDays: number;
  revisions?: number;
  features?: string[];
};

export type ExpressGig = {
  id: string;
  providerId: string;
  title: string;
  category: string;
  description: string;
  portfolioImages?: Array<{
    id: string;
    originalName?: string;
    mimeType?: string;
    size?: number;
    url?: string;
  }>;
  packages?: ExpressGigPackage[];
  isActive?: boolean;
  views?: number;
  orders?: number;
};

export type ExpressProject = {
  id: string;
  customerId: string;
  providerId: string;
  gigId?: string | null;
  conversationId?: string;
  agreementId?: string | null;
  title: string;
  scope?: string;
  deliverables?: string[];
  deliverablesHistory?: Array<{
    files?: Array<{
      id: string;
      originalName?: string;
      mimeType?: string;
      size?: number;
      url?: string;
    }>;
    message?: string;
    submittedAt?: string;
    status?: string;
  }>;
  fixedPrice: number;
  basePrice?: number;
  addons?: Array<{ kind?: ExpressAddonKind; name: string; description?: string; price: number; quantity?: number }>;
  timelineDays: number;
  revisionsAllowed?: number;
  revisionsUsed?: number;
  status: string;
  workStartedAt?: string | null;
  deadline?: string;
  escrow?: { amount?: number; status?: string; fee?: number | null; gst?: number | null; net?: number | null };
};

export type ExpressTransaction = {
  id: string;
  projectId?: string | null;
  type: string;
  amount: number;
  fee?: number;
  gst?: number;
  netAmount?: number;
  status: string;
  upiId?: string | null;
  createdAt?: string;
};

export type ExpressParticipant = {
  id: string;
  name: string;
  avatar?: string;
  role?: "customer" | "provider" | "admin";
  isVerified?: boolean;
  isOnline?: boolean;
};

export type ExpressConversation = {
  id: string;
  participants: ExpressParticipant[];
  gigId?: string | null;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount?: Record<string, number>;
  escrowStatus?: string;
  isBlocked?: boolean;
};

export type ExpressAddonKind = "catalog" | "custom";
export type ExpressAddonStatus = "requested" | "approved" | "rejected" | "withdrawn";

/** Provider catalog add-on, priced per category and offered inside agreements. */
export type ExpressAddon = {
  id: string;
  providerId: string;
  /** Set when the row comes from the admin-managed catalog. */
  catalogId?: string | null;
  category: string;
  name: string;
  description?: string;
  price: number;
  /** "one-time", "month", "post", … shown after the price. */
  priceUnit?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

/** One admin catalog add-on suggested to a provider for their own category. */
export type ExpressCatalogAddon = {
  /** Catalog id, used to turn the offering on or off. */
  id: string;
  category: string;
  name: string;
  description?: string;
  price: number;
  priceUnit?: string;
  sortOrder?: number;
  /** Whether this provider currently offers it to customers. */
  isActive?: boolean;
  providerAddonId?: string | null;
};

export type ExpressProviderAddonsResponse = {
  addons: ExpressAddon[];
  catalog: ExpressCatalogAddon[];
  categories: string[];
  category: string | null;
};

/**
 * Only add-ons that repeat in units can be requested more than once. An extra
 * landing page, a content-update request or a session does; a one-off setup such
 * as WhatsApp integration, blog setup, speed optimization or a booking system does not.
 */
export function addonAllowsQuantity(addon: {
  name?: string | null;
  priceUnit?: string | null;
}): boolean {
  const unit = String(addon.priceUnit ?? "one-time").toLowerCase();
  if (["post", "reel", "carousel", "pack", "employee", "candidate", "session", "request"].includes(unit)) {
    return true;
  }
  return /^(extra|additional)\b/i.test(String(addon.name ?? "").trim());
}

/** "₹1,499" for recurring add-ons, "₹999 one-time" for one-offs, "₹499/session" for per-unit ones. The "/month" suffix is intentionally not shown. */
export function addonPriceLabel(price: number, priceUnit?: string): string {
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
  if (!priceUnit || priceUnit === "one-time") return `${amount} one-time`;
  if (priceUnit === "month") return amount;
  return `${amount}/${priceUnit}`;
}

/** One add-on row on an agreement: requested, then approved or rejected by the provider. */
export type ExpressAgreementAddon = {
  id: string;
  kind: ExpressAddonKind;
  addonId?: string | null;
  name: string;
  description?: string;
  price: number;
  priceUnit?: string;
  quantity?: number;
  lineTotal?: number;
  note?: string;
  status: ExpressAddonStatus;
  requestedBy?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  decisionNote?: string;
};

export type ExpressAgreementAddonsResponse = {
  agreement: {
    id: string;
    status: "pending" | "approved" | "rejected";
    basePrice: number;
    addonTotal: number;
    totalPrice: number;
    addons: ExpressAgreementAddon[];
  };
  available: ExpressAddon[];
  category?: string | null;
  canRequest?: boolean;
  canDecide?: boolean;
};

export type ExpressAgreement = {
  agreementNumber?: number;
  title?: string;
  scope?: string;
  deliverables?: string[];
  fixedPrice?: number;
  addons?: ExpressAgreementAddon[];
  addonTotal?: number;
  totalPrice?: number;
  timelineDays?: number;
  revisions?: number;
  terms?: string;
  status?: "pending" | "approved" | "rejected" | "completed" | "cancelled";
  completedAt?: string | null;
};

export type ExpressMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  content: string;
  fileUrl?: string | null;
  fileName?: string | null;
  file?: { id: string; originalName?: string; mimeType?: string; size?: number; url?: string } | null;
  agreement?: ExpressAgreement | null;
  agreementId?: string | null;
  agreementNumber?: number | null;
  deliverable?: {
    files?: Array<{ id: string; originalName?: string; mimeType?: string; size?: number; url?: string }>;
    message?: string;
    status?: string;
  } | null;
  isMasked?: boolean;
  createdAt?: string;
};

export type ExpressAgreementListItem = {
  id: string;
  agreementNumber: number;
  title: string;
  fixedPrice: number;
  status: string;
  completedAt?: string | null;
  createdAt?: string;
  hasChapter: boolean;
  projectId?: string | null;
};

export type ExpressAgreementsResponse = {
  success: boolean;
  agreements: ExpressAgreementListItem[];
  activeAgreement?: ExpressAgreementListItem | null;
  canCreateAgreement: boolean;
};

export type ExpressMessagesResponse = {
  success: boolean;
  chapter: string;
  messages: ExpressMessage[];
  hasOlder?: boolean;
  nextCursor?: string | null;
};

/** Display order for categories everywhere. Keep in sync with backend CATEGORY_BASE_PRICES. */
export const GIG_CATEGORIES = [
  // Build & Support
  "Website Development",
  "Mobile App Development",
  "UI/UX Design",
  "Instant Tech Support",
  "Managed Tech Operations",
  "QA Services",
  // AI & Security
  "AI Chatbots",
  "Custom AI Products",
  "Smart AI Integrations",
  "Cloud Services",
  "Cyber & Tech Security",
  "Data Analytics & Research",
  // Hire Talent & Creative
  "CTO & Tech Co-founder",
  "Hire Tech Talent",
  "Hourly Tech Talent",
  "Video Editing",
  "Graphic Design",
  "Emerging Technologies",
  // Marketing & Growth
  "SEO & Analytics",
  "Social Media Account Management",
  "Instagram & Facebook Marketing",
  "Google & Meta Ads Management",
  "LinkedIn Marketing",
  "Influencers Marketing",
] as const;

/**
 * Sub-category chips per category. Keep in sync with backend constants/subCategories.js.
 */
export const SUB_CATEGORIES: Record<string, readonly string[]> = {
  "Website Development": ["Landing Page", "Business Website", "WordPress/CMS", "E-commerce", "Custom Web App"],
  "Mobile App Development": ["Flutter App", "Android App", "iOS App", "MVP Build", "API Integration"],
  "UI/UX Design": ["Website UI", "Mobile App UI", "Wireframes", "Clickable Prototype", "Design System"],
  "Cloud Services": ["Cloud Setup", "Website Deployment", "SSL Setup", "CI/CD", "Cloud Migration", "Cost Optimization"],
  "Cyber & Tech Security": ["Security Scan", "SSL + Firewall", "Malware Removal", "Vulnerability Assessment", "Penetration Testing"],
  "AI Chatbots": ["Website Bot", "WhatsApp Bot", "Lead/Booking Bot", "Support Bot", "Voice Bot"],
  "Custom AI Products": ["AI Prototype", "AI Content Tool", "AI Document Reader", "AI for Website", "Custom AI SaaS"],
  "Smart AI Integrations": ["AI Assistant", "AI Auto-reply", "AI Search", "AI Image Generation", "Workflow Automation"],
  "Instant Tech Support": ["Quick Fix", "Website Bug", "Email/Domain Issue", "Software Setup", "Site Down"],
  "Managed Tech Operations": [
    "Website & App Management",
    "Server",
    "Cloud & Hosting",
    "Security & Backups",
    "Bug Fixes & Support",
    "Monthly Tech Reports",
  ],
  "Hourly Tech Talent": ["Bug Fixes", "Speed Boost", "API Integration", "Code Review", "New Feature"],
  "CTO & Tech Co-founder": ["Tech Strategy", "Architecture", "Hiring Guidance", "Roadmap", "Tech Leadership"],
  "SEO & Analytics": ["SEO Audit", "Keywords", "GA4 Setup", "Google Business Profile", "Reports"],
  "Social Media Account Management": ["All Handles", "Daily Instagram Post/Video", "Content Calendar", "Community Management", "Whole"],
  "Instagram & Facebook Marketing": ["Content", "Reels & Stories", "Profile Optimization", "Growth Reports"],
  "Google & Meta Ads Management": ["Google Search & Display Ads", "Meta Campaigns", "Audience Targeting", "Conversion Tracking", "Monthly Reports"],
  "LinkedIn Marketing": ["Profile", "Company Page", "Posts", "LinkedIn Ads", "Lead-gen"],
  "Video Editing": ["Reels", "Short-form Edits", "YouTube Videos", "Subtitles", "Motion Graphics", "Colour & Sound"],
  "Graphic Design": ["Social Media Posts", "Logo", "Posters & Flyers", "Banners", "Business Cards", "Brochures", "Brand Kit", "Packaging"],
  "QA Services": ["Manual Testing", "Automation", "API Testing", "App Testing"],
  "Data Analytics & Research": ["Data Cleaning", "Market Research", "Dashboards", "Reports"],
  "Emerging Technologies": ["Blockchain", "Web3", "IoT", "AR/VR", "Custom scope"],
  "Influencers Marketing": ["Instagram", "YouTube", "LinkedIn", "Nano", "Micro", "Macro", "Mega", "Barter"],
  "Hire Tech Talent": ["Developer", "Designer", "AI Engineer", "DevOps", "QA", "Data Analyst"],
};

/** Emoji/icons for common skills (used on cards and profile). */
export const SKILL_ICONS: Record<string, string> = {
  React: "⚛️", "Node.js": "🟢", TypeScript: "💙", Python: "🐍", Go: "🐹", AWS: "☁️", Docker: "🐳",
  PostgreSQL: "🐘", MongoDB: "🍃", FastAPI: "⚡", NestJS: "🪺", GraphQL: "◈", Flutter: "💙",
  Firebase: "🔥", Figma: "🎨", "Next.js": "▲", Express: "🚂", JWT: "🔑", gRPC: "📡",
  PyTorch: "🔥", "Scikit-learn": "📊", Streamlit: "🎈", Pandas: "🐼", Transformers: "🤗",
  Frontend: "🖥️", Backend: "⚙️", "Full Stack": "🧩", Android: "🤖", iOS: "🍎", LLM: "🧠",
  RAG: "📚", Chatbots: "💬", "AI Agents": "🤖",
};

export const MAX_SUB_CATEGORIES = 10;

export function isObjectId(value: string | undefined | null): boolean {
  return Boolean(value && /^[a-fA-F0-9]{24}$/.test(value));
}

export type ExpressReview = {
  id: string;
  projectId: string;
  customerId: string;
  providerId: string;
  rating: number;
  comment?: string;
  createdAt?: string;
};

export type DashboardStats = {
  earnings: { total: number; pending: number; withdrawn: number };
  activeProjects: number;
  rating: number;
  views: number;
  conversion: number | null;
};

export type EarningsPayload = {
  total: number;
  pending: number;
  withdrawn: number;
  available?: number;
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    netAmount?: number;
    status: string;
    createdAt?: string;
    upiId?: string | null;
  }>;
  withdrawals?: Array<{
    id: string;
    type: string;
    amount: number;
    status: string;
    createdAt?: string;
    upiId?: string | null;
  }>;
};

/** The three preset profile pictures customers can pick from (in /public/avatars). */
export const AVATAR_OPTIONS = Array.from({ length: 3 }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");
  return { id: `avatar_${number}`, url: `/avatars/avatar_${number}.jpg` };
});

/**
 * Resolves a stored avatar to an image URL: one of the three customer presets or
 * an uploaded picture. Providers upload their own photo, so an empty string is
 * returned when nothing usable is set and the caller shows their initials.
 */
export function presetAvatar(value?: string | null): string {
  const avatar = String(value ?? "").trim();
  // Any stored preset still renders, even ones no longer offered for selection.
  if (/^\/avatars\/avatar_\d{2}\.jpg$/.test(avatar)) return avatar;
  if (/^https?:\/\//i.test(avatar)) return avatar;
  return "";
}

/**
 * Customers never see a provider's full name: "Rudra Kant Pandey" becomes
 * "Rudra K." — first name plus the initial of the next name.
 */
export function publicProviderName(name?: string | null): string {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Provider";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

/** The signup placeholder title is not a real headline, so cards hide it. */
export function providerHeadline(title?: string | null): string {
  const text = String(title ?? "").trim();
  return !text || text === "New Provider" ? "" : text;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.map((p) => p[0]).slice(0, 2).join("") || "SW").toUpperCase();
}

export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/**
 * Exact INR amount. ShareWork never abbreviates a price: a ₹2,999 service shows
 * ₹2,999, never ₹3k, and a ₹1,45,000 project shows ₹1,45,000, never ₹1.45L.
 */
export function formatInr(amount: number): string {
  if (!Number.isFinite(amount)) return "₹0";
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function padDescription(text: string, min = 100): string {
  const trimmed = text.trim();
  if (trimmed.length >= min) return trimmed;
  const filler = " Fixed-price ShareWork gig. Scope, timeline, and revisions are listed in the package details.";
  let out = trimmed || "Fixed-price expert gig.";
  while (out.length < min) out += filler;
  return out.slice(0, Math.max(min, trimmed.length));
}

export function apiProjectStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    discussion: "Discussion",
    agreement_pending: "Agreement pending",
    escrow_funded: "Escrow funded",
    in_progress: "In progress",
    delivered: "Delivered",
    completed: "Completed",
    cancelled: "Cancelled",
    disputed: "Disputed",
  };
  return labels[status] ?? status.replace(/_/g, " ");
}
