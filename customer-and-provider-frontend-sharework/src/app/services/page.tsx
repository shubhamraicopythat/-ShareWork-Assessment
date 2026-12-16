import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/marketing/MarketingPage";
import {
  HOW_SHAREWORK_WORKS,
  SERVICE_FAQS,
  SERVICE_INCLUDES,
  SERVICE_SEO,
} from "@/lib/site-content";
import { SITE_URL, jsonLd } from "@/lib/site";

export const metadata: Metadata = {
  title: "Hire Developers at Fixed Prices | ShareWork",
  description:
    "Hire vetted website, app, UI/UX, AI and IT experts from ₹999. Fixed prices, clear scope and escrow protection. Compare services and hire with confidence.",
  alternates: { canonical: "/services" },
};

/** Service list with the starting price each card already shows. */
const servicesJsonLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "ShareWork services",
  itemListElement: SERVICE_SEO.map((service, index) => {
    const amount = Number(service.price.replace(/[^\d]/g, ""));
    return {
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Service",
        name: service.title.replace(" | ShareWork", ""),
        description: service.description,
        serviceType: service.category,
        areaServed: "Worldwide",
        provider: {
          "@type": "Organization",
          name: "ShareWork",
          url: SITE_URL,
        },
        ...(amount > 0
          ? {
              offers: {
                "@type": "Offer",
                price: amount,
                priceCurrency: "INR",
              },
            }
          : {}),
      },
    };
  }),
};

export default function ServicesPage() {
  return (
    <MarketingPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(servicesJsonLd) }}
      />
      <PageHero
        eyebrow="Services"
        title="Hire tech talent at fixed prices."
        description="Choose the outcome you need, see a starting price, and work with a vetted technologist through a clear, escrow-protected scope."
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
        <SectionHeading
          eyebrow="Choose a service"
          title="Start with the work you need done."
          description="Every category has a fixed starting price. Final scope, delivery time and add-ons are agreed before escrow is funded."
        />

        <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_SEO.map((service) => (
            <article
              key={service.category}
              className="flex flex-col rounded-xl border border-[#E4E5E7] bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#C41820]/35 hover:shadow-[0_10px_28px_rgba(0,0,0,0.06)]"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A8D92]">
                  {service.category}
                </p>
                <span className="shrink-0 rounded-full bg-[#FDE9EA] px-2.5 py-1 text-[10px] font-bold text-[#991B1B]">
                  {service.price}
                </span>
              </div>

              <h2 className="mt-3 text-[17px] font-bold leading-snug tracking-[-0.02em] text-[#111111]">
                {service.title.replace(" | ShareWork", "")}
              </h2>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-[#62646A]">
                {service.description}
              </p>

              <Link
                href={service.href}
                aria-label={service.title}
                className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-bold text-[#E11D25] transition hover:gap-2.5"
              >
                Explore this service
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </Section>

      <Section tone="muted">
        <SectionHeading
          eyebrow="What is included"
          title="A clear scope, a fixed price and protected payment."
          description="The same safeguards apply across every ShareWork service."
        />

        <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_INCLUDES.map((item) => (
            <div
              key={item}
              className="flex items-start gap-3 rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-white">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
              <p className="text-[13px] leading-relaxed text-[#404145]">
                {item}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_SHAREWORK_WORKS.map((step, index) => (
            <article
              key={step.title}
              className="rounded-xl border border-[#E4E5E7] bg-white p-4"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#E11D25]">
                Step {index + 1}
              </p>
              <h3 className="mt-1.5 text-[14px] font-bold text-[#111111]">
                {step.title}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-[#62646A]">
                {step.body}
              </p>
            </article>
          ))}
        </div>

        <p className="mt-6 text-[13px] text-[#62646A]">
          Delivery time and the typical cost range are confirmed in your
          fixed-price quote before escrow is funded. Have a question about a
          service?{" "}
          <Link
            href="/faq"
            className="font-semibold text-[#E11D25] underline underline-offset-2"
          >
            Read the FAQs
          </Link>{" "}
          or email{" "}
          <a
            href="mailto:support@thesharework.com"
            className="font-semibold text-[#E11D25] underline underline-offset-2"
          >
            support@thesharework.com
          </a>
          .
        </p>

        <div className="mt-10 max-w-[820px]">
          <h3 className="text-[20px] font-extrabold tracking-[-0.025em] text-[#111111]">
            Service FAQs
          </h3>
          <div className="mt-4 divide-y divide-[#E4E5E7] border-y border-[#E4E5E7]">
            {SERVICE_FAQS.map((item, index) => (
              <details
                key={item.question}
                className="group py-1"
                open={index === 0}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[13.5px] font-bold text-[#111111] marker:content-none">
                  <span>{item.question}</span>
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] text-[16px] leading-none text-[#62646A] transition group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 pr-10 text-[13px] leading-relaxed text-[#404145]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>

        <div className="mt-8">
          <Link
            href="/search"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#222325] px-6 text-[13px] font-bold text-white transition hover:bg-[#111111]"
          >
            Search experts
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Section>
    </MarketingPage>
  );
}
