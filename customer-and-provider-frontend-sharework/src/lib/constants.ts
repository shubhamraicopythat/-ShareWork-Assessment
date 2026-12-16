export const ROLES = ["customer", "provider", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = [
  "Web Development",
  "AI & Automation",
  "Mobile Apps",
  "Design & UX",
  "Data & Analytics",
  "Cloud & DevOps",
  "Marketing",
  "Writing & Content",
] as const;

/** Discover chips. `category` matches Express SERVICE_CATEGORIES (keys of CATEGORY_BASE_PRICES). */
export const DISCOVER_CHIPS = [
  { id: "all", label: "All", category: "" },
  { id: "website", label: "Website Development", category: "Website Development" },
  { id: "mobile", label: "Mobile App Development", category: "Mobile App Development" },
  { id: "design", label: "UI/UX Design", category: "UI/UX Design" },
  { id: "cloud-services", label: "Cloud Services", category: "Cloud Services" },
  { id: "cyber-security", label: "Cyber & Tech Security", category: "Cyber & Tech Security" },
  { id: "ai-chatbots", label: "AI Chatbots", category: "AI Chatbots" },
  { id: "custom-ai-products", label: "Custom AI Products", category: "Custom AI Products" },
  { id: "smart-ai-integrations", label: "Smart AI Integrations", category: "Smart AI Integrations" },
  { id: "instant-tech-support", label: "Instant Tech Support", category: "Instant Tech Support" },
  { id: "managed-tech-operations", label: "Managed Tech Operations", category: "Managed Tech Operations" },
  { id: "hourly-tech-talent", label: "Hourly Tech Talent", category: "Hourly Tech Talent" },
  { id: "cto-cofounder", label: "CTO & Tech Co-founder", category: "CTO & Tech Co-founder" },
  { id: "seo-analytics", label: "SEO & Analytics", category: "SEO & Analytics" },
  { id: "social-accounts", label: "Social Media Account Management", category: "Social Media Account Management" },
  { id: "instagram-facebook-marketing", label: "Instagram & Facebook Marketing", category: "Instagram & Facebook Marketing" },
  { id: "google-meta-ads-management", label: "Google & Meta Ads", category: "Google & Meta Ads Management" },
  { id: "linkedin-marketing", label: "LinkedIn Marketing", category: "LinkedIn Marketing" },
  { id: "video-editing", label: "Video Editing", category: "Video Editing" },
  { id: "graphic-design", label: "Graphic Design", category: "Graphic Design" },
  { id: "qa-services", label: "QA Services", category: "QA Services" },
  { id: "data-analytics-research", label: "Data Analytics & Research", category: "Data Analytics & Research" },
  { id: "emerging-technologies", label: "Emerging Technologies", category: "Emerging Technologies" },
  { id: "influencers-marketing", label: "Influencers Marketing", category: "Influencers Marketing" },
  { id: "hire-tech-talent", label: "Hire Tech Talent", category: "Hire Tech Talent" },
] as const;

export const HTML_EXPERTS = [
  { id: 1, name: "Aarav Mehta", title: "Full-Stack React & Node.js Expert", rating: 4.9, reviews: 127, projects: 89, location: "Bengaluru", online: true, skills: ["React", "Node.js", "Postgres"], price: 15000, avatar: "AM", category: "Web Dev" },
  { id: 2, name: "Sara Khan", title: "Mobile App Developer - Flutter", rating: 4.8, reviews: 94, projects: 62, location: "Delhi", online: true, skills: ["Flutter", "Firebase", "UI/UX"], price: 12000, avatar: "SK", category: "Mobile" },
  { id: 3, name: "Vikram Patel", title: "AI/ML Engineer - LLMs & RAG", rating: 5, reviews: 56, projects: 41, location: "Pune", online: false, skills: ["Python", "LangChain", "OpenAI"], price: 35000, avatar: "VP", category: "AI" },
  { id: 4, name: "Neha Singh", title: "UI/UX Designer - SaaS & Dashboards", rating: 4.9, reviews: 112, projects: 78, location: "Mumbai", online: true, skills: ["Figma", "Design System", "Prototyping"], price: 8000, avatar: "NS", category: "Design" },
  { id: 5, name: "Rohan Das", title: "DevOps & Cloud Infrastructure", rating: 4.7, reviews: 71, projects: 53, location: "Hyderabad", online: false, skills: ["AWS", "Docker", "Kubernetes"], price: 20000, avatar: "RD", category: "DevOps" },
  { id: 6, name: "Ishita Roy", title: "Backend Engineer - APIs & Scale", rating: 4.9, reviews: 88, projects: 67, location: "Kolkata", online: true, skills: ["Go", "Redis", "Microservices"], price: 18000, avatar: "IR", category: "Web Dev" },
] as const;

export const HTML_INBOX = [
  { id: 1, name: "Aarav Mehta", last: "Sure, I can deliver in 7 days...", time: "2m", unread: 2, online: true },
  { id: 2, name: "Sara Khan", last: "Agreement approved! Funding escrow", time: "1h", unread: 0, online: true },
  { id: 3, name: "Vikram Patel", last: "Delivered final model for review", time: "3h", unread: 1, online: false },
] as const;

export const HTML_THREAD = [
  { from: "them" as const, text: "Hi! I reviewed your SaaS dashboard brief. I can do a fixed price of ₹1,999 in 5 days, 2 revisions. Shall I draft agreement?" },
  { from: "me" as const, text: "Yes please. Scope: Analytics, auth, billing page, responsive." },
] as const;

export const HTML_AGREEMENT = {
  title: "SaaS Dashboard Build",
  scope: "Build responsive dashboard with analytics, auth, billing.",
  deliverables: "Source code, Figma, Deployment",
  price: "2999",
  timeline: "7 days",
  revisions: "2",
} as const;

export const HTML_DELIVERY = "github.com/sharework/saas-dash • preview link + Loom";
export const HTML_ABOUT = "Fixed price expert. No hourly. I deliver production-ready code with docs, Figma, and deployment. Chat to scope, agree, escrow, deliver.";

export function htmlExpertByName(name: string) {
  return HTML_EXPERTS.find((e) => e.name.toLowerCase() === name.trim().toLowerCase()) ?? null;
}

export const BUDGET_CHIPS = [
  { id: "html", label: "Budget ₹5,000 – ₹50,000+", minPrice: 5000, maxPrice: 50000 },
] as const;

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const DEMO_OTP = "123456";
export const PLATFORM_FEE_RATE = 0.1;
export const GST_ON_FEE_RATE = 0.18;
/** Flat platform fee charged to the customer (INR). Provider % fee is unchanged. */
export const CUSTOMER_PLATFORM_FEE = 99;

export function feeBreakdown(gross: number) {
  // Provider-side percentage fee (unchanged)
  const platformFee = Math.round(gross * PLATFORM_FEE_RATE);
  const gst = Math.round(platformFee * GST_ON_FEE_RATE);
  const netToProvider = Math.max(0, gross - platformFee - gst);
  // Customer also pays a flat ₹99 platform fee on top of the project total
  const customerPlatformFee = CUSTOMER_PLATFORM_FEE;
  const customerTotal = gross + customerPlatformFee;
  return { gross, platformFee, gst, netToProvider, customerPlatformFee, customerTotal };
}

export interface PricePackage {
  id?: string;
  name: string;
  price: number;
  deliveryDays: number;
  description?: string;
  features: string[];
}

/** "Starts from" price per category, in the display order of the pricing guide. */
export const CATEGORY_BASE_PRICES: Record<string, number> = {
  "Website Development": 2999,
  "Mobile App Development": 9999,
  "UI/UX Design": 1999,
  "Cloud Services": 1999,
  "Cyber & Tech Security": 2999,
  "AI Chatbots": 2999,
  "Custom AI Products": 1999,
  "Smart AI Integrations": 1499,
  "Instant Tech Support": 499,
  "Managed Tech Operations": 14999,
  "Hourly Tech Talent": 499,
  "CTO & Tech Co-founder": 499,
  "SEO & Analytics": 3999,
  "Social Media Account Management": 9999,
  "Instagram & Facebook Marketing": 1499,
  "Google & Meta Ads Management": 4999,
  "LinkedIn Marketing": 1499,
  "Video Editing": 299,
  "Graphic Design": 199,
  "QA Services": 2999,
  "Data Analytics & Research": 9999,
  "Emerging Technologies": 12999,
  "Influencers Marketing": 2499,
  "Hire Tech Talent": 4999,
};

/**
 * Categories where the provider sets their own price instead of inheriting a
 * fixed starting price. The ceiling is ₹1,00,000.
 */
export const CATEGORY_PRICE_RANGES: Record<string, { min: number; max: number }> = {
  "Influencers Marketing": { min: 2499, max: 100000 },
};

/** Categories that bill the provider's own hourly rate. Every other category is fixed-price. */
export const HOURLY_PRICING_CATEGORY = "Hourly Tech Talent";

export function categoryUsesHourlyPricing(category?: string | null) {
  return String(category ?? "").trim() === HOURLY_PRICING_CATEGORY;
}

/** The range for a range-priced category, or null for fixed-price categories. */
export function categoryPriceRange(category: string) {
  return CATEGORY_PRICE_RANGES[category?.trim() ?? ""] ?? null;
}

export const SERVICE_CATEGORIES = Object.keys(CATEGORY_BASE_PRICES);

/** Fixed price = base. Prices display with * */
export function packagesForCategory(category: string): PricePackage[] {
  const base = CATEGORY_BASE_PRICES[category] ?? 1999;
  return [
    { name: "Fixed price", price: base, deliveryDays: 5, description: "Core fixed-price deliverable", features: ["Scope as listed", "2 revisions"] },
  ];
}

export const HTML_PACKAGES: PricePackage[] = packagesForCategory("AI Chatbots");

export function defaultPackages(): PricePackage[] {
  return packagesForCategory("AI Chatbots");
}

export function packagesForService(svc: { packages?: PricePackage[] }): PricePackage[] {
  if (svc.packages && svc.packages.length > 0) return svc.packages;
  return defaultPackages();
}

export const PROJECT_STATUSES = [
  "INQUIRY",
  "AGREEMENT_PENDING",
  "AGREEMENT_ACCEPTED",
  "ESCROW_PENDING",
  "ESCROW_FUNDED",
  "IN_PROGRESS",
  "DELIVERED",
  "REVISION_REQUESTED",
  "APPROVED",
  "PAYMENT_RELEASED",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const AGREEMENT_STATUSES = ["pending", "accepted", "rejected"] as const;
export const ESCROW_STATUSES = ["pending", "funded", "released", "cancelled"] as const;
export const DELIVERY_STATUSES = ["pending", "approved"] as const;
export const WITHDRAWAL_STATUSES = ["pending", "processing", "completed", "failed"] as const;

/** Transitions allowed per project status. Key = from status, value = allowed next. */
export const PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  INQUIRY: ["AGREEMENT_PENDING", "CANCELLED"],
  AGREEMENT_PENDING: ["AGREEMENT_ACCEPTED", "CANCELLED"],
  AGREEMENT_ACCEPTED: ["ESCROW_PENDING", "CANCELLED"],
  ESCROW_PENDING: ["ESCROW_FUNDED", "IN_PROGRESS", "CANCELLED"],
  ESCROW_FUNDED: ["IN_PROGRESS", "DISPUTED"],
  IN_PROGRESS: ["DELIVERED", "DISPUTED"],
  DELIVERED: ["REVISION_REQUESTED", "APPROVED", "DISPUTED"],
  REVISION_REQUESTED: ["DELIVERED", "DISPUTED"],
  APPROVED: ["PAYMENT_RELEASED", "COMPLETED", "DISPUTED"],
  PAYMENT_RELEASED: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  DISPUTED: [],
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  INQUIRY: "Inquiry",
  AGREEMENT_PENDING: "Agreement pending",
  AGREEMENT_ACCEPTED: "Agreement accepted",
  ESCROW_PENDING: "Escrow pending",
  ESCROW_FUNDED: "Escrow funded",
  IN_PROGRESS: "In progress",
  DELIVERED: "Delivered",
  REVISION_REQUESTED: "Revision requested",
  APPROVED: "Approved",
  PAYMENT_RELEASED: "Payment released",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  DISPUTED: "Disputed",
};

export const PROJECT_STATUS_COLORS: Record<ProjectStatus, string> = {
  INQUIRY: "bg-zinc-100 text-zinc-600",
  AGREEMENT_PENDING: "bg-amber-50 text-amber-700",
  AGREEMENT_ACCEPTED: "bg-amber-50 text-amber-700",
  ESCROW_PENDING: "bg-amber-50 text-amber-700",
  ESCROW_FUNDED: "bg-blue-50 text-blue-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  DELIVERED: "bg-violet-50 text-violet-700",
  REVISION_REQUESTED: "bg-orange-50 text-orange-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  PAYMENT_RELEASED: "bg-emerald-50 text-emerald-700",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-zinc-100 text-zinc-500",
  DISPUTED: "bg-red-50 text-red-700",
};

export const WITHDRAWAL_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
};

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(value: string | Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(typeof value === "string" ? new Date(value) : value);
}

export function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(typeof value === "string" ? new Date(value) : value);
}

export function timeAgo(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
}