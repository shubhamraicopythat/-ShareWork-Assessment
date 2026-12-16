"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bot,
  Check,
  Clapperboard,
  ClipboardCheck,
  Clock,
  Headset,
  Paintbrush,
  Sparkles,
  Cloud,
  Cpu,
  Globe,
  Megaphone,
  Palette,
  Rocket,
  ServerCog,
  ShieldCheck,
  Smartphone,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { CATEGORY_BASE_PRICES, CATEGORY_PRICE_RANGES } from "@/lib/constants";
import { categoryIconSrc } from "@/lib/category-icons";
import { HOME_CATEGORIES, SHOW_THREE_HOME_CATEGORIES } from "@/lib/home-categories";
import CategoryTile from "./CategoryTile";
import { useLocale } from "@/lib/i18n/LocaleContext";
import HowItWorks from "./HowItWorks";
import CtaBanner from "./CtaBanner";
import Testimonials from "./Testimonials";
import {
  ServiceImpact,
  WhyShareWork,
} from "./ImpactSections";

type ExpertCategory = {
  title: string;
  icon: LucideIcon;
  searchCategory: string;
  /** Tiles that are pricing modes rather than categories link elsewhere. */
  href?: string;
};

/** Display groups, in the order the category grid is presented on the home page. */
const CATEGORY_GROUPS: Array<{ heading: string; items: ExpertCategory[] }> = [
  {
    heading: "Build & Support",
    items: [
      { title: "Website Development", icon: Globe, searchCategory: "Website Development" },
      { title: "Mobile App Development", icon: Smartphone, searchCategory: "Mobile App Development" },
      { title: "UI/UX Design", icon: Palette, searchCategory: "UI/UX Design" },
      { title: "Instant Tech Support", icon: Headset, searchCategory: "Instant Tech Support" },
      { title: "Managed Tech Operations", icon: ServerCog, searchCategory: "Managed Tech Operations" },
      { title: "QA Services", icon: ClipboardCheck, searchCategory: "QA Services" },
    ],
  },
  {
    heading: "AI & Security",
    items: [
      { title: "AI Chatbots", icon: Bot, searchCategory: "AI Chatbots" },
      { title: "Custom AI Products", icon: Sparkles, searchCategory: "Custom AI Products" },
      { title: "Smart AI Integrations", icon: Cpu, searchCategory: "Smart AI Integrations" },
      { title: "Cloud Services", icon: Cloud, searchCategory: "Cloud Services" },
      { title: "Cyber & Tech Security", icon: ShieldCheck, searchCategory: "Cyber & Tech Security" },
      { title: "Data Analytics & Research", icon: BarChart3, searchCategory: "Data Analytics & Research" },
    ],
  },
  {
    heading: "Hire Talent & Creative",
    items: [
      { title: "CTO & Tech Co-founder", icon: Rocket, searchCategory: "CTO & Tech Co-founder" },
      { title: "Hire Tech Talent", icon: Users, searchCategory: "Hire Tech Talent" },
      { title: "Hourly Tech Talent", icon: Clock, searchCategory: "Hourly Tech Talent" },
      { title: "Video Editing", icon: Clapperboard, searchCategory: "Video Editing" },
      { title: "Graphic Design", icon: Paintbrush, searchCategory: "Graphic Design" },
      { title: "Emerging Technologies", icon: Cpu, searchCategory: "Emerging Technologies" },
    ],
  },
  {
    heading: "Marketing & Growth",
    items: [
      { title: "SEO & Analytics", icon: BarChart3, searchCategory: "SEO & Analytics" },
      { title: "Social Media Account Management", icon: Megaphone, searchCategory: "Social Media Account Management" },
      { title: "Instagram & Facebook Marketing", icon: Megaphone, searchCategory: "Instagram & Facebook Marketing" },
      { title: "Google & Meta Ads Management", icon: Target, searchCategory: "Google & Meta Ads Management" },
      { title: "LinkedIn Marketing", icon: Megaphone, searchCategory: "LinkedIn Marketing" },
      { title: "Influencers Marketing", icon: Megaphone, searchCategory: "Influencers Marketing" },
    ],
  },
];

function ExpertSolutionsSection() {
  const router = useRouter();

  return (
    <section id="features" className="bg-white">
      <div className="mx-auto max-w-[1400px] px-4 pb-16 pt-13 md:px-8 md:pb-20">
        <div className="mb-8 text-center">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[#929292]">
            Explore Our Services
          </p>

          <h2 className="text-2xl font-bold tracking-tight text-[#222325] sm:text-3xl lg:text-4xl">
            Turn Your Ideas Into Solutions
          </h2>

        </div>

        {/* Three top-level categories, always in one row. Each opens /explore/<slug>. */}
        {SHOW_THREE_HOME_CATEGORIES ? (
          <div className="mx-auto mt-2 grid max-w-[760px] grid-cols-3 gap-x-3 gap-y-5 sm:gap-6">
            {HOME_CATEGORIES.map((category) => (
              <CategoryTile
                key={category.slug}
                href={`/explore/${category.slug}`}
                title={category.title}
                icon={category.icon}
                iconSrc={category.iconSrc}
              />
            ))}
          </div>
        ) : (
        <>
        {/* Categories, grouped in the order they are presented on the home page. */}
        {CATEGORY_GROUPS.map((group) => (
          <div key={group.heading} className="mt-9 first:mt-0 sm:mt-12">
            <h3 className="text-center text-[19px] font-semibold tracking-[-0.02em] text-[#222325] sm:text-[22px]">
              {group.heading}
            </h3>

            <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-5 md:grid-cols-4 lg:grid-cols-6">
              {group.items.map((cat) => {
                const Icon = cat.icon;
                const iconSrc = categoryIconSrc(cat.searchCategory);

                return (
                  <article
                    key={cat.searchCategory}
                    onClick={() =>
                      router.push(
                        cat.href ??
                        `/search?category=${encodeURIComponent(
                          cat.searchCategory
                        )}`
                      )
                    }
                    className="group flex cursor-pointer flex-col items-center rounded-2xl border border-[#E4E5E7] bg-white p-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#C41820]/80 hover:bg-[#FDE9EA] hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] sm:p-5"
                  >
                    <span className="flex h-[54px] w-[54px] items-center justify-center overflow-hidden rounded-xl bg-[#F5F5F6] text-[#222325] transition-colors duration-300 group-hover:bg-[#F7B9BC] sm:h-[60px] sm:w-[60px] sm:rounded-2xl">
                      {iconSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={iconSrc} alt={`${cat.searchCategory} services`} className="h-[44px] w-[44px] object-contain" />
                      ) : (
                        <Icon className="h-6 w-6" strokeWidth={2} />
                      )}
                    </span>

                    <h4 className="mt-4 text-center text-[13px] font-bold leading-snug tracking-[-0.02em] text-[#222325] sm:text-[15px]">
                      {cat.title}
                    </h4>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
        </>
        )}
      </div>
    </section>
  );
}

interface PricePackage {
  label: string;
  price: number;
  per: string;
  features: string[];
  cta: string;
  searchCategory: string;
  icon: LucideIcon;
}

const PRICE_PACKAGES: PricePackage[] = [
  {
    label: "Website Development",
    price: CATEGORY_BASE_PRICES["Website Development"],
    per: "",
    features: ["5-page website", "Business or landing page", "WhatsApp / Instagram button add-on"],
    cta: "Get Website",
    searchCategory: "Website Development",
    icon: Globe,
  },
  {
    label: "Mobile App Development",
    price: CATEGORY_BASE_PRICES["Mobile App Development"],
    per: "",
    features: ["5-screen Android / Flutter app", "MVP build", "API integration"],
    cta: "Build App",
    searchCategory: "Mobile App Development",
    icon: Smartphone,
  },
  {
    label: "UI/UX Design",
    price: CATEGORY_BASE_PRICES["UI/UX Design"],
    per: "",
    features: ["5 screens (website or app)", "Wireframes", "Clickable prototype add-on"],
    cta: "Get Design",
    searchCategory: "UI/UX Design",
    icon: Palette,
  },
  {
    label: "Cloud Services",
    price: CATEGORY_BASE_PRICES["Cloud Services"],
    per: "",
    features: ["Cloud setup", "Website deployment", "SSL setup add-on"],
    cta: "Set Up Cloud",
    searchCategory: "Cloud Services",
    icon: Cloud,
  },
  {
    label: "Cyber & Tech Security",
    price: CATEGORY_BASE_PRICES["Cyber & Tech Security"],
    per: "",
    features: ["Website security scan", "SSL + firewall", "Vulnerability assessment add-on"],
    cta: "Secure My Business",
    searchCategory: "Cyber & Tech Security",
    icon: ShieldCheck,
  },
  {
    label: "AI Chatbots",
    price: CATEGORY_BASE_PRICES["AI Chatbots"],
    per: "",
    features: ["Website FAQ bot", "WhatsApp bot add-on", "Train on business data add-on"],
    cta: "Build a Chatbot",
    searchCategory: "AI Chatbots",
    icon: Bot,
  },
  {
    label: "Custom AI Products",
    price: CATEGORY_BASE_PRICES["Custom AI Products"],
    per: "",
    features: ["AI prototype", "AI content or document tool", "Custom AI SaaS"],
    cta: "Build With AI",
    searchCategory: "Custom AI Products",
    icon: Sparkles,
  },
  {
    label: "Smart AI Integrations",
    price: CATEGORY_BASE_PRICES["Smart AI Integrations"],
    per: "",
    features: ["AI assistant on your site or app", "AI auto-reply", "Workflow automation"],
    cta: "Add AI",
    searchCategory: "Smart AI Integrations",
    icon: Cpu,
  },
  {
    label: "Instant Tech Support",
    price: CATEGORY_BASE_PRICES["Instant Tech Support"],
    per: "",
    features: ["30-minute fix", "Website bug or site down", "Email / domain issue"],
    cta: "Fix It Now",
    searchCategory: "Instant Tech Support",
    icon: Headset,
  },
  {
    label: "Hourly Tech Talent",
    price: CATEGORY_BASE_PRICES["Hourly Tech Talent"],
    per: "/hr",
    features: ["Bug fixes & speed boosts", "API integration", "Code review & new features"],
    cta: "Hire by the Hour",
    searchCategory: "Hourly Tech Talent",
    icon: Clock,
  },
  {
    label: "Managed Tech Operations",
    price: CATEGORY_BASE_PRICES["Managed Tech Operations"],
    per: "/mo",
    features: ["Monthly managed tech", "Deployments & uptime monitoring", "Patching & backups"],
    cta: "Run My Tech",
    searchCategory: "Managed Tech Operations",
    icon: ServerCog,
  },
  {
    label: "CTO & Tech Co-founder",
    price: CATEGORY_BASE_PRICES["CTO & Tech Co-founder"],
    per: "",
    features: ["Consultation call", "Tech strategy & architecture", "Fractional CTO add-on"],
    cta: "Find a CTO",
    searchCategory: "CTO & Tech Co-founder",
    icon: Rocket,
  },
  {
    label: "SEO & Analytics",
    price: CATEGORY_BASE_PRICES["SEO & Analytics"],
    per: "",
    features: ["SEO audit + setup", "Keywords & GA4 setup", "Google Business Profile add-on"],
    cta: "Grow My Traffic",
    searchCategory: "SEO & Analytics",
    icon: BarChart3,
  },
  {
    label: "Social Media Account Management",
    price: CATEGORY_BASE_PRICES["Social Media Account Management"],
    per: "/mo",
    features: ["30 posts / 30 days", "All handles", "Community management"],
    cta: "Manage My Socials",
    searchCategory: "Social Media Account Management",
    icon: Megaphone,
  },
  {
    label: "Instagram & Facebook Marketing",
    price: CATEGORY_BASE_PRICES["Instagram & Facebook Marketing"],
    per: "",
    features: ["Profile + content", "Reels & stories", "Growth reports"],
    cta: "Grow My Socials",
    searchCategory: "Instagram & Facebook Marketing",
    icon: Megaphone,
  },
  {
    label: "Google & Meta Ads Management",
    price: CATEGORY_BASE_PRICES["Google & Meta Ads Management"],
    per: "/mo",
    features: ["Monthly account management", "Google Search & Display Ads", "Meta campaigns"],
    cta: "Run My Ads",
    searchCategory: "Google & Meta Ads Management",
    icon: Target,
  },
  {
    label: "LinkedIn Marketing",
    price: CATEGORY_BASE_PRICES["LinkedIn Marketing"],
    per: "",
    features: ["Profile optimization", "Company page & posts", "LinkedIn Ads"],
    cta: "Grow on LinkedIn",
    searchCategory: "LinkedIn Marketing",
    icon: Megaphone,
  },
  {
    label: "Video Editing",
    price: CATEGORY_BASE_PRICES["Video Editing"],
    per: "",
    features: ["Quick edit (up to 30 sec)", "Reels & short-form edits", "Subtitles & motion graphics"],
    cta: "Edit My Video",
    searchCategory: "Video Editing",
    icon: Clapperboard,
  },
  {
    label: "Graphic Design",
    price: CATEGORY_BASE_PRICES["Graphic Design"],
    per: "",
    features: ["1 social media post", "Logo & brand kit", "Posters, banners & brochures"],
    cta: "Get Design Work",
    searchCategory: "Graphic Design",
    icon: Paintbrush,
  },
  {
    label: "QA Services",
    price: CATEGORY_BASE_PRICES["QA Services"],
    per: "",
    features: ["Manual testing", "Automation add-on", "API & app testing"],
    cta: "Test My Product",
    searchCategory: "QA Services",
    icon: ClipboardCheck,
  },
  {
    label: "Data Analytics & Research",
    price: CATEGORY_BASE_PRICES["Data Analytics & Research"],
    per: "",
    features: ["Data analysis", "Market research", "Dashboards & reports"],
    cta: "Get Data Insights",
    searchCategory: "Data Analytics & Research",
    icon: BarChart3,
  },
  {
    label: "Emerging Technologies",
    price: CATEGORY_BASE_PRICES["Emerging Technologies"],
    per: "",
    features: ["Blockchain & Web3", "IoT & AR/VR", "Custom scope quoted in chat"],
    cta: "Build What's Next",
    searchCategory: "Emerging Technologies",
    icon: Cpu,
  },
  {
    label: "Influencers Marketing",
    price: CATEGORY_BASE_PRICES["Influencers Marketing"],
    per: "",
    features: ["Nano to Mega creators", "Post, reel, story & UGC video", "Cash or barter"],
    cta: "Run a Campaign",
    searchCategory: "Influencers Marketing",
    icon: Megaphone,
  },
];

const TYPING_MS = 75;
const ERASING_MS = 35;
const HOLD_MS = 1600;
const RESTART_MS = 500;

/** Types "Starting at Just ₹199" over and over, with a blinking caret. */
function TypedStartingAt() {
  const { formatMoney } = useLocale();
  const price = formatMoney(199);
  const phrase = `Starting at Just ${price}`;
  const priceStart = phrase.length - price.length;
  const [count, setCount] = useState(0);
  const [erasing, setErasing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;

    let timer: number;
    if (!erasing && count === phrase.length) {
      timer = window.setTimeout(() => setErasing(true), HOLD_MS);
    } else if (erasing && count === 0) {
      timer = window.setTimeout(() => setErasing(false), RESTART_MS);
    } else {
      timer = window.setTimeout(
        () => setCount((value) => value + (erasing ? -1 : 1)),
        erasing ? ERASING_MS : TYPING_MS,
      );
    }

    return () => window.clearTimeout(timer);
  }, [count, erasing, phrase.length, reduceMotion]);

  const visibleCount = reduceMotion ? phrase.length : count;
  const shown = phrase.slice(0, visibleCount);

  return (
    <span className="inline-flex min-h-[1.1em] items-baseline whitespace-nowrap">
      <span aria-hidden="true">
        {shown.slice(0, priceStart)}
        <span className="text-[#E11D25]">{shown.slice(priceStart)}</span>
        <span
          aria-hidden="true"
          className={`ml-0.5 inline-block h-[0.85em] w-[3px] translate-y-[0.06em] bg-[#E11D25] ${visibleCount === phrase.length ? "animate-pulse" : ""
            }`}
        />
      </span>
      <span className="sr-only">{phrase}</span>
    </span>
  );
}

function FixedPricePackages() {
  const router = useRouter();
  const { formatMoney } = useLocale();

  return (
    <section id="pricing" className="scroll-mt-28 px-1 py-3 sm:px-6 sm:py-14 lg:px-8">
      {/* Heading */}
      <div className="flex flex-col items-center text-center">
        <h2 className="text-[27px] font-semibold leading-[1.12] tracking-[-0.04em] text-[#111111] sm:text-[32px] md:text-[40px]">
          Clear Pricing. No Surprise.
          <br />
          <TypedStartingAt />
        </h2>

        <p className="mt-3 max-w-[560px] text-[13px] leading-relaxed text-[#62646A] sm:mt-4 sm:text-[14px] md:text-[15px]">
          Transparent pricing for every business need. Fixed prices where the
          scope is fixed, a starting price for creative and influencer work,
          and a price range you can filter by.
        </p>
      </div>

      {/* Pricing cards */}
      <div className="mx-auto mt-7 grid w-full max-w-7xl grid-cols-2 gap-2 sm:mt-10 sm:gap-5 lg:grid-cols-4 lg:gap-4">
        {PRICE_PACKAGES.map((pkg) => {
          const Icon = pkg.icon;
          // These categories quote a range; providers set their own price.
          // Influencer campaigns are shown as a starting price instead, since
          // creators price per post/reel/story rather than within one band.
          const priceRange =
            pkg.searchCategory === "Influencers Marketing"
              ? undefined
              : CATEGORY_PRICE_RANGES[pkg.searchCategory];

          return (
            <article
              key={pkg.searchCategory}
              className="price-card-wave group relative isolate flex min-w-0 flex-col overflow-hidden rounded-xl border-2 border-[#5d5b5b1c] bg-white p-3 transition-all duration-300 hover:-translate-y-1 hover:border-[#C41820]/40 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] sm:rounded-2xl sm:p-5 lg:p-7"
            >
              {/* Hover wave effect */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
              >
                <div className="price-card-wave-fill absolute inset-0" />
              </div>
              {/* Icon and price */}
              <div className="flex min-w-0 items-start justify-between gap-1.5 sm:gap-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl bg-[#F5F5F6] text-[#222325] group-hover:bg-[#222325ae] group-hover:text-white transition duration-300 delay-100"
                >
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2} />
                </span>

                <div className="flex min-w-0 flex-col items-end pt-1 text-right">
                  <span className="text-[8px] font-semibold uppercase tracking-[0.06em] text-[#95979D] sm:text-[10px] sm:tracking-[0.1em]">
                    {priceRange ? "Price range" : "Starts at"}
                  </span>

                  <div className="mt-1 flex min-w-0 items-baseline gap-0.5 whitespace-nowrap">
                    <span
                      className={
                        priceRange
                          ? "text-[11px] font-extrabold leading-none tracking-[-0.03em] text-[#111111] sm:text-[14px]"
                          : "text-[16px] font-extrabold leading-none tracking-[-0.04em] text-[#111111] sm:text-[21px] sm:tracking-[-0.03em]"
                      }
                    >
                      {priceRange
                        ? `${formatMoney(priceRange.min)} – ${formatMoney(priceRange.max)}`
                        : formatMoney(pkg.price)}
                    </span>
                    <span className="max-w-[48px] truncate text-[9px] text-[#95979D] sm:max-w-none sm:text-[12px]">
                      {pkg.per}
                    </span>
                  </div>
                </div>
              </div>

              {/* Category label */}
              <p className="mt-4 break-words group-hover:text-[#111111] transition text-[10px] font-bold uppercase leading-snug tracking-[0.06em] text-[#62646A] sm:mt-5 sm:text-[12px] sm:tracking-[0.1em]">
                {pkg.label}
              </p>

              {/* Features: hidden on mobile, visible on sm and above */}
              <ul className="mt-5 hidden flex-1 space-y-3 sm:block sm:mt-6">
                {pkg.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[#404145] sm:text-[14px]"
                  >
                    <span
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-white"
                    >
                      <Check className="h-3 w-3" strokeWidth={3.5} />
                    </span>
                    <span className="min-w-0 text-xs">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/search?category=${encodeURIComponent(pkg.searchCategory)}`
                  )
                }
                className="mt-5 group/cta cursor-pointer inline-flex min-h-9 w-full min-w-0 items-center justify-center gap-1 rounded-full px-2 py-2 text-[10px] font-bold leading-tight transition delay-75 sm:mt-7 sm:min-h-11 sm:gap-2 sm:px-4 sm:py-3 sm:text-[14px] border border-[#222325] bg-white text-[#222325] hover:bg-[#111111] hover:text-white"
              >
                <span className="min-w-0 break-words">{pkg.cta}</span>
                <ArrowRight className="h-3 w-3 shrink-0 sm:h-4 sm:w-4 group-hover/cta:translate-x-1 transition duration-500" strokeWidth={2.5} />
              </button>
            </article>
          );
        })}
      </div>

      <Testimonials />
    </section>
  );
}

const TALENT_RECRUITMENT_BENEFITS = [
  {
    number: "01",
    title: "Specialized tech professionals",
    description:
      "Connect with skilled developers and technology professionals across multiple disciplines.",
  },
  {
    number: "02",
    title: "Profiles, resumes & portfolios",
    description:
      "Review candidate experience, skills, resumes, and work before making contact.",
  },
  {
    number: "03",
    title: "Flexible hiring options",
    description:
      "Find professionals for full-time, part-time, contract, or project-based roles.",
  },
  {
    number: "04",
    title: "Direct candidate discovery",
    description:
      "Search, evaluate, and connect directly with relevant technology talent.",
  },
];

/** Recruitment is separate from the fixed-price service grid. */
function TalentRecruitmentSection() {
  const router = useRouter();

  return (
    <section
      aria-labelledby="hire-tech-talent-heading"
      className="mx-auto mt-12 w-full max-w-7xl px-0 sm:mt-16"
    >
      <div className="relative overflow-hidden bg-[#090A09] text-white sm:rounded-2xl">

        {/* Ambient background accents */}
        <div className="pointer-events-none absolute -right-32 -top-32 h-[320px] w-[320px] rounded-full bg-[#E11D25]/8 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-40 left-1/3 h-[300px] w-[300px] rounded-full bg-[#E11D25]/5 blur-[110px]" />

        <div className="relative grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">

          {/* =========================================================
              LEFT — VISUAL + CTA
          ========================================================= */}
          <div className="p-4 sm:p-6 lg:p-8 xl:p-10">

            {/* Small eyebrow */}
            <div className="mb-5 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E11D25]" />

              <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#8D908D] sm:text-[10px]">
                Tech Talent Recruitment
              </span>
            </div>

            {/* Video */}
            <div className="group relative aspect-[16/9] w-full overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#111210] sm:rounded-[26px]">
              <video
                src="/videos/tech-talent.mp4"
                poster="/images/tech-talent-poster.png"
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
              />

              {/* Image overlay */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-black/10" />

              {/* Floating label */}
              <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/45 px-3 py-2 backdrop-blur-md">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11D25]">
                  <Check
                    className="h-3 w-3 text-white"
                    strokeWidth={3}
                  />
                </span>

                <span className="text-[9px] font-semibold text-white sm:text-[10px]">
                  Find your next hire
                </span>
              </div>

              {/* Top-right accent */}
              <div className="absolute right-4 top-4 h-8 w-8 rounded-full border border-white/10 bg-black/30 backdrop-blur-md" />
            </div>

            {/* Heading */}
            <div className="mt-7 max-w-[620px]">
              <h3
                id="hire-tech-talent-heading"
                className="text-[32px] font-extrabold leading-[0.98] tracking-[-0.055em] text-white sm:text-[42px] lg:text-[48px] xl:text-[54px]"
              >
                Build your team
                <br />
                with the <span className="text-[#E11D25]">right talent.</span>
              </h3>

              <p className="mt-4 max-w-[570px] text-[12px] leading-[1.75] text-[#8E918E] sm:text-[14px]">
                Discover skilled developers and technology professionals
                ready to bring your next project to life. Explore profiles,
                review experience, and connect directly with the people
                you need.
              </p>
            </div>

            {/* CTA */}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() =>
                  router.push("/search?category=Hire%20Tech%20Talent")
                }
                className="group flex min-h-[52px] w-full items-center justify-between rounded-full bg-[#E11D25] px-5 py-1.5 text-left transition-all duration-300 hover:bg-[#EF4444] hover:shadow-[0_0_35px_rgba(220,38,38,0.22)] sm:w-auto sm:min-w-[230px]"
              >
                <span className="text-[12px] font-bold text-white sm:text-[13px]">
                  Find Tech Talent
                </span>

                <span className="ml-6 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#E11D25] transition-transform duration-300 group-hover:translate-x-3">
                  <ArrowRight
                    className="h-4 w-4"
                    strokeWidth={2.5}
                  />
                </span>
              </button>

              <span className="text-[9px] font-medium text-[#626662] sm:ml-1 sm:text-[10px]">
                No package or subscription required
              </span>
            </div>
          </div>

          {/* =========================================================
              RIGHT — BENEFITS
          ========================================================= */}
          <div
            className="
              relative
              border-t
              border-white/[0.08]
              px-5
              py-5

              sm:p-7

              lg:border-l
              lg:border-t-0
              lg:p-8

              xl:p-10
            "
          >

            {/* Header */}
            <div className="flex items-start justify-between gap-5">
              <div>
                {/* Always visible */}
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#E11D25]">
                  Why hire here
                </p>

                {/* Hidden on mobile */}
                <h4
                  className="
                    mt-2
                    hidden
                    text-[25px]
                    font-bold
                    leading-tight
                    tracking-[-0.04em]
                    text-white

                    sm:block
                    sm:text-[30px]
                  "
                >
                  Everything you need
                  <br />
                  to hire smarter.
                </h4>
              </div>

              {/* Header arrow */}
              <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] sm:flex lg:h-11 lg:w-11">
                <ArrowUpRight
                  className="h-4 w-4 text-[#E11D25]"
                  strokeWidth={2}
                />
              </div>
            </div>

            {/* Benefits */}
            <div className="mt-4 sm:mt-8">
              {TALENT_RECRUITMENT_BENEFITS.map((benefit, index) => (
                <div
                  key={benefit.number}
                  className={`
                    group
                    flex
                    items-center
                    gap-3
                    py-3

                    sm:items-start
                    sm:gap-4
                    sm:py-5

                    ${
                      index !== TALENT_RECRUITMENT_BENEFITS.length - 1
                        ? "border-b border-white/[0.07]"
                        : ""
                    }
                  `}
                >
                  {/* Number */}
                  <div className="w-6 shrink-0 sm:w-8">
                    <span className="text-[9px] font-bold tracking-wider text-[#E11D25] sm:text-[10px]">
                      {benefit.number}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="min-w-0">
                    <h5 className="text-[12px] font-bold text-[#F0F1EF] sm:text-[14px]">
                      {benefit.title}
                    </h5>

                    {/* Hidden on mobile */}
                    <p
                      className="
                        mt-1.5
                        hidden
                        max-w-[390px]
                        text-[11px]
                        leading-[1.65]
                        text-[#777B77]

                        sm:block
                      "
                    >
                      {benefit.description}
                    </p>
                  </div>

                  {/* Arrow */}
                  <div
                    className="
                      ml-auto
                      flex
                      h-6
                      w-6
                      shrink-0
                      items-center
                      justify-center
                      rounded-full
                      border
                      border-white/[0.07]
                      opacity-50
                      transition-all
                      duration-300

                      sm:h-7
                      sm:w-7

                      group-hover:border-[#E11D25]/40
                      group-hover:opacity-100
                    "
                  >
                    <ArrowUpRight
                      className="h-2.5 w-2.5 text-[#E11D25] sm:h-3 sm:w-3"
                      strokeWidth={2}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom recruitment statement */}
            <div
              className="
                mt-4
                rounded-[14px]
                border
                border-[#E11D25]/15
                bg-[#E11D25]/[0.05]
                px-3
                py-3

                sm:mt-7
                sm:rounded-[18px]
                sm:p-5
              "
            >
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div
                  className="
                    flex
                    h-7
                    w-7
                    shrink-0
                    items-center
                    justify-center
                    rounded-full
                    bg-[#E11D25]

                    sm:h-8
                    sm:w-8
                  "
                >
                  <Users
                    className="h-3 w-3 text-white sm:h-3.5 sm:w-3.5"
                    strokeWidth={2.5}
                  />
                </div>

                <div>
                  <p className="text-[9px] font-bold text-white sm:text-[11px]">
                    Your next great hire could be here.
                  </p>

                  <p className="mt-0.5 text-[8px] leading-relaxed text-[#777B77] sm:text-[10px]">
                    Browse talent and start a conversation directly.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}

function ProviderCtaSection() {
  return (
    <section className="bg-[#FAFAFA] p-4 md:px-8 md:py-16">
      <div className="mx-auto max-w-[1400px]">
        <div className="relative overflow-hidden rounded-2xl bg-[#E11D25] px-5 py-12 sm:px-8 sm:py-14 md:px-10 md:py-16">
          {/* Same gradient as the "Ready to build?" banner, desktop only. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(100deg,#F87171_0%,#E11D25_45%,#991B1B_100%)] md:block"
          />
          {/* Soft glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[80%] -translate-x-1/2 rounded-full bg-white/20 blur-[90px] sm:-top-32 sm:h-72 sm:w-[70%] sm:blur-[120px]"
          />

          <div className="relative flex flex-col items-center text-center">
            {/* Heading */}
            <h2 className="max-w-[750px] text-[26px] font-extrabold leading-[1.12] tracking-[-0.035em] text-white sm:text-[32px] md:text-[38px] lg:text-[40px]">
              Find the right people to get work done.
            </h2>

            {/* Description */}
            <p className="mt-4 max-w-[700px] text-[13px] leading-relaxed text-white/90 sm:text-[15px] md:text-[16px]">
              Connect with trusted service providers, discover opportunities and get work done with confidence.
            </p>

            {/* CTA */}
            <a
              href="#features"
              className="mt-7 inline-flex min-h-11 w-full max-w-[300px] items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-center text-[13px] font-semibold leading-tight text-[#222325] transition-colors duration-200 hover:bg-[#111111] hover:text-white sm:mt-8 sm:w-auto sm:max-w-none sm:px-8 sm:text-[15px]"
            >
              <span>Explore Services</span>
              <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}


export default function Features() {
  return (
    <>
      <ExpertSolutionsSection />


      <HowItWorks />
      <CtaBanner />
      <WhyShareWork />

      <section id="popular-services" className="bg-[#FAFAFA] pt-6">
        <div className="mx-auto max-w-[1400px] px-4 md:px-8">
          <FixedPricePackages />
          {/* <TalentRecruitmentSection /> */}
        </div>
      </section>

      {/* <ServiceImpact /> */}

      <ProviderCtaSection />
    </>
  );
}
