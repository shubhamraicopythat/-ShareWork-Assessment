import type { Metadata } from "next";
import Link from "next/link";
import { MarketingPage, PageHero, Section } from "@/components/marketing/MarketingPage";
import LiveProjectsGrid from "@/components/app/LiveProjectsGrid";

export const metadata: Metadata = {
  title: "Live Projects: Sites and Apps by ShareWork Experts",
  description:
    "Browse live websites and apps our technologists have worked on. See the real projects, visit the sites and hire the people behind them.",
  alternates: { canonical: "/live-projects" },
};

export default function LiveProjectsPage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Live projects"
        title="Real projects, live on the web."
        description="A selection of live sites and apps built by technologists on ShareWork. Open one, see the work, and meet the person behind it."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/search"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325]"
          >
            Browse experts
          </Link>
        </div>
      </PageHero>

      <Section>
        <LiveProjectsGrid />
      </Section>
    </MarketingPage>
  );
}
