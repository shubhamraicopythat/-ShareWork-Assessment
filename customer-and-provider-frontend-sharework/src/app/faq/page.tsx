import type { Metadata } from "next";
import { FaqPage } from "@/components/legal/LegalPage";
import { FAQ_ITEMS } from "@/lib/legal-content";
import { jsonLd } from "@/lib/site";

export const metadata: Metadata = {
  title: "FAQ: Prices, Escrow and Fees | ShareWork",
  description:
    "Answers on fixed prices, escrow, vetting, refunds, platform fees, full-time hiring and the no-contact policy. Read the FAQ before you hire.",
  alternates: { canonical: "/faq" },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer.join(" "),
    },
  })),
};

export default function FaqRoute() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(faqJsonLd) }}
      />
      <FaqPage />
    </>
  );
}
