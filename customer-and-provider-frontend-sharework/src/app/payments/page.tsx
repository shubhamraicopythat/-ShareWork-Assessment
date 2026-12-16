import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock3, ShieldCheck, Wallet } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingPage";
import { DISPUTE_STEPS, PAYMENT_STEPS } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Payments, Payouts and Refunds | ShareWork",
  description:
    "How ShareWork escrow works: when technologists get paid, how refunds and disputes are reviewed, and what the 10% platform fee and 18% GST cover.",
  alternates: { canonical: "/payments" },
};

const TIMELINES = [
  {
    value: "On the order",
    label: "the review window to approve a delivery or raise an issue",
  },
  {
    value: "48 hours",
    label: "for the technologist to respond and fix an issue",
  },
  {
    value: "After approval",
    label: "the technologist payout is processed",
  },
  {
    value: "Original method",
    label: "an approved refund returns to the payment method used",
  },
] as const;

export default function PaymentsPage() {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Money, held safely"
        title="Payments, payouts and refunds."
        description="Clients fund escrow before work starts. Technologists are paid when the work is approved. If something goes wrong, a neutral team reviews the chat, scope and delivery."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/services"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
          >
            Explore services
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/faq"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325]"
          >
            Read the FAQs
          </Link>
        </div>
      </PageHero>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <div>
            <SectionHeading
              eyebrow="How payment works"
              title="Fund escrow. Approve the work. Release the payment."
              description="The platform fee and GST are shown before you pay, so there is no surprise on the final amount."
            />

            <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D25]" />
              <p className="text-[13px] leading-relaxed text-[#62646A]">
                Escrow protects both sides. The client knows the money is
                committed, and the technologist knows it is available before
                work starts.
              </p>
            </div>
          </div>

          <ol className="space-y-3">
            {PAYMENT_STEPS.map((step, index) => (
              <li
                key={step}
                className="flex gap-4 rounded-xl border border-[#E4E5E7] bg-white p-4"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-[13px] font-bold text-white">
                  {index + 1}
                </span>
                <p className="pt-1 text-[14px] leading-relaxed text-[#404145]">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#FECACA] bg-[#FDE9EA] p-4">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-[#991B1B]" />
          <p className="text-[13px] leading-relaxed text-[#5C2326]">
            <span className="font-bold text-[#111111]">Hourly hires:</span> the
            client pays for the hours booked and approved, held in escrow until
            the work is confirmed.
          </p>
        </div>
      </Section>

      <Section tone="muted">
        <SectionHeading
          eyebrow="If the client isn't satisfied"
          title="A clear path to a fair outcome."
          description="Most issues are fixed directly. If they are not, ShareWork reviews the evidence and decides."
        />

        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {DISPUTE_STEPS.map((step, index) => (
            <article
              key={step}
              className="rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E11D25]">
                Step {index + 1}
              </span>
              <p className="mt-2 text-[14px] leading-relaxed text-[#404145]">
                {step}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {TIMELINES.map((item) => (
            <article
              key={item.value}
              className="rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <p className="text-[24px] font-extrabold tracking-[-0.04em] text-[#111111]">
                {item.value}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#62646A]">
                {item.label}
              </p>
            </article>
          ))}
        </div>

        <p className="mt-6 text-[12px] leading-relaxed text-[#7A7D82]">
          Refund timing depends on the payment method and is confirmed when the
          refund is approved. The full{" "}
          <Link
            href="/terms"
            className="font-semibold text-[#E11D25] underline underline-offset-2"
          >
            Terms and Conditions
          </Link>{" "}
          govern how a dispute is handled.
        </p>
      </Section>

      <Section>
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-[#0B0C0B] p-5 text-white sm:p-6 md:flex-row md:items-center">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F7B9BC]">
              <Wallet className="h-4 w-4" />
              Need help with a payment?
            </p>
            <h2 className="mt-3 max-w-[620px] text-[25px] font-extrabold leading-[1.12] tracking-[-0.03em] text-white sm:text-[30px]">
              Talk to a human before the problem gets bigger.
            </h2>
            <p className="mt-2 max-w-[580px] text-[13px] leading-relaxed text-white/60">
              Send the project details and what happened. We will look at the
              escrow record and the on-platform conversation.
            </p>
          </div>

          <Link
            href="/business#contact"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-[#E11D25] px-6 text-[13px] font-bold text-white transition hover:bg-[#C41820]"
          >
            Contact support
          </Link>
        </div>
      </Section>
    </MarketingPage>
  );
}
