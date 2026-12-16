/**
 * Approved landing presentation content (not marketplace entities).
 * Marketplace cards/categories come from GET /api/landing.
 */

export const POPULAR_SEARCH_CHIPS = [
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

export const FEE_STRIP_COPY = "Fixed-price escrow • No hourly surprises • 10% + GST 18%";

export const HOW_IT_WORKS_CARDS = [
  {
    n: 1,
    title: "Fixed Packages",
    desc: "No hourly billing. Prices follow the category: ₹2,999.",
    pills: ["Fixed price ₹2,999"],
    kind: "pills" as const,
  },
  {
    n: 2,
    title: "Escrow Protection",
    desc: "Funds locked after agreement. Released only after delivery approval. 100% safe.",
    flow: "Chat → Agreement → Locked → Delivery → Payment",
    kind: "flow" as const,
  },
  {
    n: 3,
    title: "Anti-Leakage Policy",
    desc: "Keep chat inside ShareWork. External contact sharing is flagged. Platform fee 10% + GST 18%.",
    warn: "Sharing email/phone outside = account review",
    kind: "warn" as const,
  },
] as const;


export const SIMPLE_WORKFLOW_STEPS = [
  {
    title: "Share your idea",
    description:
      "Tell us what you want to build — website, app, or fix. Takes 2 mins.",
    video: "/how-it-works-video/step1.mp4",
    poster: "/how-it-works-video/posters/step1.png",
  },
  {
    title: "Match with experts",
    description:
    "We connect you with hand vetted experts who build in fixed price.",
    video: "/how-it-works-video/step2.mp4",
    poster: "/how-it-works-video/posters/step2.png",
  },
  {
    title: "Get working solution",
    description:
    "Track progress, chat direct, pay before work starts — escrow safe.",
    video: "/how-it-works-video/step3.mp4",
    poster: "/how-it-works-video/posters/step3.png",
  },
];


export interface FooterLink {
  label: string;
  /** Route or in-page anchor. Omitted when there is no destination yet. */
  href?: string;
  /** Client action handled by the footer instead of a navigation. */
  action?: "provider-signup";
}

export const FOOTER_COLUMNS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: "Services",
    links: [
      { label: "All services", href: "/services" },
      { label: "Website Dev", href: "/search?category=Website%20Development" },
      { label: "App Dev", href: "/search?category=Mobile%20App%20Development" },
      { label: "UI/UX Design", href: "/search?category=UI%2FUX%20Design" },
      { label: "AI Solutions", href: "/search?category=AI%2FML%20Development" },
      { label: "Cyber Security", href: "/search?category=Cyber%20Security%20%26%20IT%20Security" },
      { label: "Hire Tech Talent", href: "/search?category=Hire%20Tech%20Talent" },
    ],
  },
  {
    heading: "For Providers",
    links: [
      { label: "Early Access", action: "provider-signup" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Payments & payouts", href: "/payments" },
      { label: "Guides", href: "/guides" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About ShareWork", href: "/about" },
      { label: "ShareWork for Business", href: "/business" },
      { label: "FAQ", href: "/faq" },
      { label: "Contact", href: "mailto:support@thesharework.com" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Payments & refunds", href: "/payments" },
      { label: "Guides", href: "/guides" },
      { label: "Grievance redressal", href: "/grievance" },
      { label: "Terms & Conditions", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
    ],
  },
];

export const FOOTER_DESCRIPTION =
  "ShareWork connects businesses and individuals with vetted technologists for websites, apps, AI and tech support. Fixed price, escrow protected.";

/** Marketing badge copy matching prototype footer (not a live metric). */
export const FOOTER_EXPERTS_BADGE =
  "Vetted technologists • escrow protected";

export const FOOTER_COPYRIGHT = "Fixed-price marketplace early access.";

export const COVER_GRADIENTS = [
  "from-violet-500 to-indigo-500",
  "from-blue-500 to-cyan-500",
  "from-emerald-500 to-teal-500",
  "from-orange-500 to-amber-500",
  "from-red-500 to-red-600",
  "from-slate-700 to-slate-900",
] as const;

export const HERO_SUBTITLE =
  "Chat → Agreement → Escrow → Delivery → Payment.";
