import {
  BarChart3,
  Bot,
  Clapperboard,
  ClipboardCheck,
  Clock,
  Cloud,
  Cpu,
  Globe,
  Headset,
  Megaphone,
  Paintbrush,
  Palette,
  Rocket,
  ServerCog,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Home page shows these three top-level categories. Each one opens
 * /explore/<slug>, which lists its subcategories. A subcategory tile still goes
 * to the existing /search?category=<title>, so search is unchanged.
 *
 * Set to false to bring back the old grouped grid on the home page.
 */
export const SHOW_THREE_HOME_CATEGORIES = true;

export type HomeSubcategory = {
  /** Must match the category name used by /search and the backend. */
  title: string;
  icon: LucideIcon;
};

export type HomeCategory = {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  icon: LucideIcon;
  /** Existing art from /public/categories, shown on the home card. */
  iconSrc: string;
  subcategories: HomeSubcategory[];
};

export const HOME_CATEGORIES: HomeCategory[] = [
  {
    slug: "technology",
    title: "Technology",
    tagline: "Build, ship and secure your product",
    description:
      "Websites, apps, design, cloud, security, data and AI, delivered by vetted experts at fixed prices.",
    icon: Cpu,
    iconSrc: "/categories/1.png",
    subcategories: [
      { title: "Website Development", icon: Globe },
      { title: "Mobile App Development", icon: Smartphone },
      { title: "UI/UX Design", icon: Palette },
      { title: "Instant Tech Support", icon: Headset },
      { title: "Managed Tech Operations", icon: ServerCog },
      { title: "QA Services", icon: ClipboardCheck },
      { title: "AI Chatbots", icon: Bot },
      { title: "Custom AI Products", icon: Sparkles },
      { title: "Smart AI Integrations", icon: Cpu },
      { title: "Cloud Services", icon: Cloud },
      { title: "Cyber & Tech Security", icon: ShieldCheck },
      { title: "Data Analytics & Research", icon: BarChart3 },
      { title: "Emerging Technologies", icon: Cpu },
    ],
  },
  {
    slug: "talent",
    title: "Talent",
    tagline: "Hire vetted tech people",
    description:
      "Bring in a CTO, full-time talent or hourly experts without a long hiring cycle.",
    icon: Users,
    iconSrc: "/categories/11.png",
    subcategories: [
      { title: "CTO & Tech Co-founder", icon: Rocket },
      { title: "Hire Tech Talent", icon: Users },
      { title: "Hourly Tech Talent", icon: Clock },
    ],
  },
  {
    slug: "marketing-creatives",
    title: "Marketing & Creatives",
    tagline: "Get seen and look great",
    description:
      "Growth marketing, ads, social media, video and design from specialists.",
    icon: Megaphone,
    iconSrc: "/categories/5.png",
    subcategories: [
      { title: "SEO & Analytics", icon: BarChart3 },
      { title: "Social Media Account Management", icon: Megaphone },
      { title: "Instagram & Facebook Marketing", icon: Megaphone },
      { title: "Google & Meta Ads Management", icon: Target },
      { title: "LinkedIn Marketing", icon: Megaphone },
      { title: "Influencers Marketing", icon: Megaphone },
      { title: "Video Editing", icon: Clapperboard },
      { title: "Graphic Design", icon: Paintbrush },
    ],
  },
];

export const homeCategoryBySlug = (slug: string): HomeCategory | undefined =>
  HOME_CATEGORIES.find((category) => category.slug === slug);

export const searchHref = (category: string): string =>
  `/search?category=${encodeURIComponent(category)}`;
