"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { useSpaNav } from "@/components/app/SpaNav";
import { POPULAR_SEARCH_CHIPS } from "@/lib/landing-content";
import { useLocale } from "@/lib/i18n/LocaleContext";

export default function Hero() {
  const spa = useSpaNav();
  const router = useRouter();
  const { t } = useLocale();
  const [query, setQuery] = useState("");

  const goToSearch = (text: string) => {
    const trimmed = text.trim();

    router.push(
      trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search"
    );
  };

  // Category chips filter by category; only the search form goes through ?q=.
  const goToCategory = (name: string) => {
    router.push(`/search?category=${encodeURIComponent(name)}`);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    goToSearch(query);
  };

  return (
    <section className="relative overflow-hidden border-b border-[#111]">
      {/* Gloss: light catching the top edge, a specular highlight and a slow shine sweep */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Subtle top highlight and bottom shadow */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0.08)_25%,rgba(255,255,255,0)_55%,rgba(0,0,0,0.16)_100%)]" />

        {/* Soft central pink glow */}
        <div className="absolute inset-0 bg-[radial-gradient(100%_85%_at_50%_55%,rgba(255,255,255,0.12)_0%,rgba(255,255,255,0.04)_45%,transparent_100%)]" />

        <div className="hero-gloss-sheen" />
      </div>
      {/* Hero background video: only behind the badge and heading */}
      <div className="relative isolate min-h-[0px] overflow-hidden sm:min-h-[310px] lg:min-h-[330px]">

        <div className="absolute inset-0 -z-20">
          {/* Mobile video: below 640px */}
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            poster="/images/hero-poster-mobile.png"
            className="h-full w-full object-cover object-center sm:hidden"
          >
            <source
              src="/videos/sharework-hero-mobile.mp4"
              type="video/mp4"
            />
          </video>

          {/* Desktop video: 640px and above */}
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            poster="/images/hero-poster.png"
            className="hidden h-full w-full object-cover object-center sm:block"
          >
            <source
              src="/videos/sharework-hero.mp4"
              type="video/mp4"
            />
          </video>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-5 sm:h-8 lg:h-10 bg-gradient-to-b from-transparent via-black/20 to-black/50"
        />

        {/* Lighter wash so the video keeps its colour; the halo below carries readability */}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gray-600/25" />

        {/* Badge and heading */}
        <div className="relative mx-auto flex max-w-[1400px] flex-col items-center px-4 pb-8 pt-16 text-center sm:px-6 sm:pt-20 lg:pt-[100px]">
          {/* Soft dark halo behind the heading so white type stays legible over the video */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[150%] w-[120%] max-w-[1200px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(0,0,0,0.50),rgba(0,0,0,0.3)_20%,transparent_100%)] blur-[6px]"
          />

          <h1 className="mt-9 max-w-[1000px] text-[45px] font-extrabold leading-[1.02] tracking-[-0.055em] text-white [text-shadow:0_6px_18px_rgba(0,0,0,0.4)] sm:text-[48px] md:text-[62px] lg:text-[72px]">
            {t("landing.heroTitle1")}
            <span className="block text-[40px] font-light tracking-[-0.045em] text-white/95 [text-shadow:0_5px_14px_rgba(0,0,0,0.45)] sm:text-[48px] md:text-[62px] lg:text-[72px]">
              {t("landing.heroTitle2")}
            </span>
          </h1>

          {/* Mobile authentication buttons */}
        <div className="mt-7 flex flex-wrap justify-center gap-3 md:hidden">
          {/* <button
            type="button"
            onClick={() => spa.goAuth("signup", "customer")}
            className="rounded-full bg-[#111111] px-6 py-3 text-[14px] font-bold text-white transition hover:bg-[#333333]"
          >
            Hire Experts
          </button> */}

          <button
            type="button"
            onClick={() => spa.goAuth("signup", "provider")}
            className="rounded-full border border-[#E4E5E7] bg-white px-6 py-3 text-[14px] font-bold text-[#222325] transition hover:bg-[#F5F5F5]"
          >
            Offer Services
          </button>
        </div>
        </div>
      </div>


      {/* Search and remaining hero content: light-red band, no video */}
      <div className="bg-[#FDE9EA]">
      <div className="relative mx-auto flex w-full max-w-[1400px] flex-col items-center px-4 pb-7 pt-5 lg:pt-8 text-center sm:px-6 sm:pt-3">
        {/* Search */}
        <form
          onSubmit={submit}
          className="mt-0 flex h-[60px] w-full max-w-[700px] items-center rounded-full border border-[#E4E5E7] bg-white p-[6px] shadow-[0_10px_30px_rgba(0,0,0,0.07)] transition focus-within:border-[#BFC1C5] sm:h-[65px]"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3 pl-4 sm:pl-5">
            <Search className="h-5 w-5 shrink-0 text-[#95979D]" />

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("landing.searchPlaceholder")}
              aria-label="Search for services"
              className="min-w-0 w-full bg-transparent pr-2 text-[13px] text-[#222325] outline-none placeholder:text-[#95979D] sm:text-[16px]"
            />
          </div>

          <button
            type="submit"
            className="flex h-full shrink-0 items-center justify-center rounded-full bg-[#111111] px-5 text-[13px] font-bold text-white transition hover:bg-[#333333] sm:min-w-[120px] sm:px-8 sm:text-[16px]"
          >
            {t("landing.search")}
          </button>
        </form>

        {/* Popular search chips */}
        <div className="popular-search-marquee mt-7 w-full max-w-[800px] overflow-hidden">
          <div className="popular-search-track flex w-max items-center gap-2.5">
            {[...POPULAR_SEARCH_CHIPS, ...POPULAR_SEARCH_CHIPS].map(
              (item, index) => (
                <button
                  key={`${item}-${index}`}
                  type="button"
                  onClick={() => goToCategory(item)}
                  className="whitespace-nowrap rounded-full border border-[#E4E5E7] bg-white px-4 py-2 text-[10px] font-medium text-[#404145] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white sm:text-[14px]"
                >
                  {item}
                </button>
              )
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Bottom divider */}
      <div className="border-t border-[#E4E5E7]" />
    </section>
  );
}