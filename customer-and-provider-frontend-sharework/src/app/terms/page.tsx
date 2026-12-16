import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS_AND_CONDITIONS } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: "Terms and Conditions | ShareWork",
  description:
    "ShareWork marketplace terms: the 10% platform fee, escrow and refunds, the strict no-contact policy, account limits, liability and governing law.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return <LegalPage doc={TERMS_AND_CONDITIONS} current="terms" />;
}
