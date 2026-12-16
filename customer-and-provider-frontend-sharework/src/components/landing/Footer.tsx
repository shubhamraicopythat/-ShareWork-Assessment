"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import Logo from "@/components/Logo";
import { useOptionalSpaNav } from "@/components/app/SpaNav";
import {
  FOOTER_COLUMNS,
  FOOTER_COPYRIGHT,
  FOOTER_DESCRIPTION,
  FOOTER_EXPERTS_BADGE,
  type FooterLink,
} from "@/lib/landing-content";

const LINK_CLASS =
  "text-left text-[13px] text-white/60 transition-colors hover:text-white sm:text-[12px]";

export default function Footer() {
  const year = new Date().getFullYear();
  const spa = useOptionalSpaNav();
  const router = useRouter();
  const [openHeading, setOpenHeading] = useState<string | null>(null);

  const renderLink = (link: FooterLink) => {
    if (link.action === "provider-signup") {
      return (
        <button
          type="button"
          onClick={() => {
            if (spa) {
              spa.goAuth("signup", "provider");
            } else {
              router.push("/?auth=signup&role=provider");
            }
          }}
          className={LINK_CLASS}
        >
          {link.label}
        </button>
      );
    }

    if (link.href?.startsWith("#")) {
      return (
        <a href={link.href} className={LINK_CLASS}>
          {link.label}
        </a>
      );
    }

    if (
      link.href?.startsWith("mailto:") ||
      link.href?.startsWith("http")
    ) {
      return (
        <a href={link.href} className={LINK_CLASS}>
          {link.label}
        </a>
      );
    }

    if (link.href) {
      return (
        <Link href={link.href} className={LINK_CLASS}>
          {link.label}
        </Link>
      );
    }

    return (
      <span className="text-[13px] text-white/40 sm:text-[12px]">
        {link.label}
      </span>
    );
  };

  return (
    <footer className="border-t border-white/10 bg-black">
      <div className="mx-auto max-w-[1400px] px-4 py-8 md:px-8 md:py-16">
        <div className="flex flex-col gap-10 lg:flex-row lg:justify-between lg:gap-20">
          {/* Brand — hidden below sm so the accordion card leads */}
          <div className="hidden max-w-[420px] sm:block">
            <Link
              href={spa ? "#" : "/"}
              aria-label="ShareWork home"
              className="inline-block"
            >
              <Logo size="lg" color="white" />
            </Link>

            <p className="mt-6 text-[14px] leading-relaxed text-white/60">
              {FOOTER_DESCRIPTION}
            </p>
          </div>

          {/* Accordion card below sm, plain columns from sm up */}
          <div className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-white/10 bg-[#0D0D0D] sm:grid sm:max-w-none sm:grid-cols-2 sm:gap-x-10 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent lg:grid-cols-4 lg:gap-x-12">
            {FOOTER_COLUMNS.map((col) => {
              const isOpen = openHeading === col.heading;

              return (
                <div
                  key={col.heading}
                  className="border-b border-white/10 sm:border-0"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenHeading(isOpen ? null : col.heading)
                    }
                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left sm:pointer-events-none sm:p-0 sm:py-0"
                  >
                    <span className="text-[16px] font-semibold text-white sm:text-[13px] sm:font-bold">
                      {col.heading}
                    </span>

                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-white/70 transition-transform duration-200 sm:hidden ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <ul
                    className={`space-y-3 px-6 pb-6 sm:mt-5 sm:block sm:p-0 sm:pb-0 ${
                      isOpen ? "block" : "hidden"
                    }`}
                  >
                    {col.links.map((link) => (
                      <li key={link.label}>{renderLink(link)}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 sm:mt-14 flex flex-col gap-4 border-t border-white/15 pt-6 text-[12px] text-white/50 md:flex-row md:items-center md:justify-between">
          <p>
            © {year} ShareWork. {FOOTER_COPYRIGHT}
          </p>

          <p className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#E11D25]" />
            <span className="text-white/70">{FOOTER_EXPERTS_BADGE}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
