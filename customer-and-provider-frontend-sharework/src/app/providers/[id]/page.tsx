import type { Metadata } from "next";
import ProviderDeepLink from "@/components/app/ProviderDeepLink";

export const metadata: Metadata = {
  title: "Expert profile — ShareWork",
  description: "View this expert's profile, gigs and fixed-price packages on ShareWork.",
};

export default async function ProviderProfileRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProviderDeepLink id={decodeURIComponent(id)} />;
}
