import type { Metadata } from "next";
import Link from "next/link";
import {
  MarketingPage,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingPage";
import {
  ABOUT_INTRO,
  ABOUT_MISSION,
  STORY_PARAGRAPHS,
  VISION_POINTS,
} from "@/lib/site-content";

export const metadata: Metadata = {
  title: "About ShareWork | Global Tech Talent Marketplace",
  description:
    "ShareWork connects businesses with vetted technologists worldwide at fixed prices. Read our story, mission and vision for fair tech work. See how we work.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Our story"
        title="Great ideas are everywhere. Affordable ways to build them are not."
        description={ABOUT_INTRO}
      />

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          <div className="space-y-4">
            {STORY_PARAGRAPHS.map((paragraph) => (
              <p
                key={paragraph}
                className="text-[14px] leading-[1.75] text-[#404145]"
              >
                {paragraph}
              </p>
            ))}

            <div className="flex flex-wrap gap-3 pt-4">
              <Link
                href="/services"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
              >
                Explore services
              </Link>
              <Link
                href="/business"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325]"
              >
                ShareWork for Business
              </Link>
            </div>
          </div>

          <aside className="h-fit rounded-xl bg-[#0B0C0B] p-5 text-white sm:p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F7B9BC]">
              Our vision
            </p>
            <h2 className="mt-3 text-[24px] font-extrabold leading-[1.12] tracking-[-0.03em] text-white">
              One project at a time, we are building the world&apos;s most
              trusted home for technology work.
            </h2>

            <ul className="mt-6 space-y-5">
              {VISION_POINTS.map((point, index) => (
                <li key={point.title} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-[12px] font-bold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-[14px] font-bold text-white">
                      {point.title}
                    </h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-white/60">
                      {point.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </Section>

      <Section tone="muted">
        <SectionHeading
          eyebrow="About ShareWork"
          title="Talent has no borders. Opportunity shouldn't either."
          description={ABOUT_MISSION}
          center
        />

        <div className="mt-6 grid gap-2.5 md:grid-cols-3">
          {[
            {
              title: "For clients",
              body: "Hire vetted technologists for websites, apps, AI and everyday tech fixes at a fixed price, with payment held safely in escrow.",
            },
            {
              title: "For technologists",
              body: "Get access to real projects, fair and transparent prices, prompt payouts and a profile that grows with every delivery.",
            },
            {
              title: "For the future",
              body: "Make technology affordable for every business and individual, and create fair, steady opportunity for technologists everywhere.",
            },
          ].map((item) => (
            <article
              key={item.title}
              className="rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <h3 className="text-[16px] font-bold text-[#111111]">
                {item.title}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#62646A]">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </Section>
    </MarketingPage>
  );
}
