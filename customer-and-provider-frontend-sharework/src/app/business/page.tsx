import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingPage";
import BusinessEnquiryForm from "@/components/marketing/BusinessEnquiryForm";
import { BUSINESS_BENEFITS, BUSINESS_STEPS } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Hire a Tech Team for Business | ShareWork",
  description:
    "Outsource websites, apps and IT operations to vetted teams. Managed delivery, flexible engagement and procurement-ready billing. Talk to us today.",
  alternates: { canonical: "/business" },
};

export default function BusinessPage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="ShareWork for Business"
        title="Technology partners for growing teams and large projects."
        description="From startups to established companies, ShareWork gives your business a dependable way to build, run and scale technology, without long hiring cycles."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="#contact"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
          >
            Talk to us
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/services"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325]"
          >
            Explore services
          </Link>
        </div>
      </PageHero>

      <Section>
        <SectionHeading
          eyebrow="What you get"
          title="A dependable way to build, run and scale."
          description="Choose the engagement that fits the work, with clear commercial terms and a team that can stay with you as you grow."
        />

        <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {BUSINESS_BENEFITS.map((benefit) => (
            <article
              key={benefit.title}
              className="rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E11D25] text-white">
                <Check className="h-4 w-4" strokeWidth={3} />
              </span>
              <h2 className="mt-4 text-[16px] font-bold tracking-[-0.015em] text-[#111111]">
                {benefit.title}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#62646A]">
                {benefit.body}
              </p>
            </article>
          ))}
        </div>
      </Section>

      <Section tone="muted">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <SectionHeading
            eyebrow="How we work with you"
            title="From a first conversation to delivery."
            description="We shortlist the right people, agree the commercial shape, then keep you close to every milestone."
          />

          <ol className="grid gap-2.5 sm:grid-cols-2">
            {BUSINESS_STEPS.map((step, index) => (
              <li
                key={step}
                className="rounded-xl border border-[#E4E5E7] bg-white p-4"
              >
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E11D25]">
                  Step {index + 1}
                </span>
                <p className="mt-2 text-[14px] font-semibold leading-relaxed text-[#222325]">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section id="contact">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div>
            <SectionHeading
              eyebrow="Talk to us"
              title="Tell us what you need."
              description="Share the product, team or problem, your budget range and your timeline. We reply within one business day."
            />

            <div className="mt-6 rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#62646A]">
                Prefer email?
              </p>
              <a
                href="mailto:support@thesharework.com?subject=ShareWork%20for%20Business"
                className="mt-2 inline-block text-[14px] font-semibold text-[#E11D25] underline underline-offset-2"
              >
                support@thesharework.com
              </a>
              <p className="mt-3 text-[12px] leading-relaxed text-[#7A7D82]">
                Include your company, what you need, your budget range and
                timeline so we can route the enquiry quickly.
              </p>
            </div>
          </div>

          <BusinessEnquiryForm />
        </div>
      </Section>
    </MarketingPage>
  );
}
