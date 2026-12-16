import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
} from "@/components/marketing/MarketingPage";
import { GUIDE_TOPICS } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Hiring and Technology Guides | ShareWork",
  description:
    "Practical guides on hiring developers, fixed-price versus hourly work, escrow, AI for small business and writing a project brief. Start here.",
  alternates: { canonical: "/guides" },
};

export default function GuidesPage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Guides"
        title="Practical guides for hiring and building with technology."
        description="Clear explanations for business owners, first-time buyers and technologists. These are the first guides we are publishing."
      >
        <Link
          href="/faq"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
        >
          Read the FAQs
          <ArrowRight className="h-4 w-4" />
        </Link>
      </PageHero>

      <Section>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {GUIDE_TOPICS.map((topic, index) => (
            <article
              key={topic}
              className="flex gap-4 rounded-xl border border-[#E4E5E7] bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#C41820]/35 hover:shadow-[0_10px_28px_rgba(0,0,0,0.06)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDE9EA] text-[13px] font-extrabold text-[#991B1B]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9B9EA3]">
                  Guide
                </p>
                <h2 className="mt-1 text-[15px] font-bold leading-snug tracking-[-0.015em] text-[#111111]">
                  {topic}
                </h2>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D25]" />
            <div>
              <p className="text-[14px] font-bold text-[#111111]">
                Need an answer before a guide is published?
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#62646A]">
                Send the question to support and we will point you to the right
                next step.
              </p>
            </div>
          </div>
          <a
            href="mailto:support@thesharework.com?subject=ShareWork%20guide%20question"
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-[#222325] bg-white px-5 text-[12px] font-bold text-[#222325] transition hover:bg-[#222325] hover:text-white"
          >
            Ask support
          </a>
        </div>
      </Section>
    </MarketingPage>
  );
}
