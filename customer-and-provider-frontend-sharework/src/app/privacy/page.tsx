import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY_POLICY } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: "Privacy Policy | ShareWork",
  description:
    "How ShareWork collects, uses, shares and protects your data on the fixed-price tech marketplace, how long we keep it and how to contact us.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY_POLICY} current="privacy" />;
}
