import { Suspense } from "react";
import type { Metadata } from "next";
import SearchPageClient from "@/components/search/SearchPageClient";

export const metadata: Metadata = {
  title: "Search experts — ShareWork",
  description: "Search fixed-price experts by keyword and browse popular categories.",
  // Faceted results are not search landing pages; /services is the indexable entry.
  robots: { index: false, follow: false },
};

export default function SearchRoute() {
  return (
    <Suspense fallback={null}>
      <SearchPageClient />
    </Suspense>
  );
}
