import type { Metadata } from "next";
import ShareWorkSpa from "@/components/app/ShareWorkSpa";

export const metadata: Metadata = {
  title: "Hire Tech Talent at Fixed Prices | ShareWork",
  description:
    "Hire vetted developers, designers and AI experts worldwide at fixed prices. Compare quotes, fund escrow and ship with confidence. Start free.",
  alternates: { canonical: "/" },
};

export default function Page() {
  return <ShareWorkSpa />;
}
