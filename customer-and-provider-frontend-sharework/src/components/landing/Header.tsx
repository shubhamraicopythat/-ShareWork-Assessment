"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Menu, ShieldCheck, X } from "lucide-react";
import Logo from "@/components/Logo";
import { useOptionalSpaNav } from "@/components/app/SpaNav";
import LocaleSwitcher from "@/components/i18n/LocaleSwitcher";
import { useLocale } from "@/lib/i18n/LocaleContext";

const MENU_GROUPS = [
  {
    heading: "Explore",
    links: [
      { label: "All services", href: "/services" },
      { label: "Live projects", href: "/live-projects" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Pricing", href: "/#pricing" },
      { label: "Why ShareWork", href: "/#why-sharework" },
      { label: "Built for the AI era", href: "/#ai-era" },
      { label: "For business", href: "/business" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "Our story", href: "/about" },
      { label: "Payments & refunds", href: "/payments" },
      { label: "Guides", href: "/guides" },
      { label: "FAQ", href: "/faq" },
      { label: "Grievance redressal", href: "/grievance" },
      { label: "Contact", href: "mailto:support@thesharework.com" },
    ],
  },
] as const;

export default function Header() {
  const spa = useOptionalSpaNav();
  const router = useRouter();
  const { t } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const goAuth = (
    mode: "login" | "signup",
    role?: "customer" | "provider",
  ) => {
    setMenuOpen(false);
    if (spa) {
      spa.goAuth(mode, role);
      return;
    }

    const params = new URLSearchParams({ auth: mode });
    if (role) params.set("role", role);
    router.push(`/?${params.toString()}`);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[#E4E5E7] bg-white">
        <div className="mx-auto flex h-[70px] max-w-[1400px] items-center justify-between gap-3 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3 md:gap-8">


            <Link
              href={spa ? "#" : "/"}
              aria-label="ShareWork — home"
              className="shrink-0 hidden md:flex"
            >
              <Logo />
            </Link>

            <Link
              href={spa ? "#" : "/"}
              aria-label="ShareWork — home"
              className="shrink-0 flex md:hidden"
            >
              <Logo size="sm" />
            </Link>

            <Link
              href="/#features"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              {t("nav.explore")}
            </Link>
            <Link
              href="/#how-it-works"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              {t("nav.howItWorks")}
            </Link>
            <Link
              href="/#pricing"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              {t("nav.pricing")}
            </Link>
            <Link
              href="/live-projects"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              {t("nav.gallery")}
            </Link>
            <Link
              href="/business"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              For business
            </Link>
            <Link
              href="/about"
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#C41820] xl:inline-flex"
            >
              Our story
            </Link>
          </div>

          <nav className="flex shrink-0 items-center gap-2 md:gap-4">
            <LocaleSwitcher showLabel />
            {/* <button
              type="button"
              onClick={() => goAuth("signup", "provider")}
              className="hidden text-[13px] font-semibold text-[#62646A] transition hover:text-[#222325] lg:inline-flex"
            >
              {t("nav.becomeProvider")}
            </button> */}
            <button
              type="button"
              onClick={() => goAuth("login")}
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#E4E5E7] bg-white px-3 text-[13px] font-semibold text-[#4D535B] transition hover:border-[#C7CAD0] hover:bg-[#F7F8F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14A800]/40 sm:px-3.5"
            >
              {t("nav.signIn")}
            </button>
            <button
              type="button"
              onClick={() => goAuth("signup", "provider")}
              className="hidden h-[32px] items-center rounded-full border border-[#222325] bg-[#222325] px-[18px] text-[13px] font-bold text-white transition-all hover:scale-110 md:inline-flex"
            >
              {t("nav.join")}
            </button>
            {/* Mobile menu trigger, first item on the left as requested. */}
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-site-menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] bg-white text-[#222325] transition hover:border-[#C7CAD0] hover:bg-[#F7F8F9] xl:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={2} />
            </button>
          </nav>
        </div>
      </header>

      {/* Provider early-access strip. The button opens provider signup directly. */}
      <div className="border-b border-[#F7C9CB] bg-[#FDE9EA]">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 md:px-8">
          <p className="text-[12.5px] leading-relaxed text-[#5C2326] sm:text-[13px]">
            <span className="font-bold">Early access for providers.</span>{" "}
            Join ShareWork as a technologist and get discovered by clients from
            day one.
          </p>
          <button
            type="button"
            onClick={() => goAuth("signup", "provider")}
            className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-[#E11D25] px-4 py-1.5 text-[12px] font-bold text-white transition hover:bg-[#C41820]"
          >
            Join as a provider
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-[80] xl:hidden">
          <button
            type="button"
            aria-label="Close menu overlay"
            onClick={closeMenu}
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
          />

          <aside
            id="mobile-site-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="absolute inset-y-0 left-0 flex w-[86%] max-w-[360px] flex-col bg-white shadow-[12px_0_40px_rgba(0,0,0,0.18)]"
          >
            <div className="flex h-[70px] shrink-0 items-center justify-between border-b border-[#E4E5E7] px-5">
              <Link href="/" aria-label="ShareWork — home" onClick={closeMenu}>
                <Logo size="sm" />
              </Link>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeMenu}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E5E7] text-[#222325] transition hover:bg-[#F7F8F9]"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            <nav className="min-h-0 flex-1 overflow-y-auto px-5 py-6 overscroll-contain">
              {MENU_GROUPS.map((group) => (
                <div key={group.heading} className="mb-7 last:mb-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9B9EA3]">
                    {group.heading}
                  </p>
                  <ul className="mt-3 space-y-1">
                    {group.links.map((link) => (
                      <li key={link.label}>
                        {link.href.startsWith("mailto:") ? (
                          <a
                            href={link.href}
                            onClick={closeMenu}
                            className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[15px] font-semibold text-[#222325] transition hover:bg-[#F7F8F9] hover:text-[#C41820]"
                          >
                            {link.label}
                            <ArrowUpRight className="h-4 w-4 text-[#A3A6AB]" />
                          </a>
                        ) : (
                          <Link
                            href={link.href}
                            onClick={closeMenu}
                            className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[15px] font-semibold text-[#222325] transition hover:bg-[#F7F8F9] hover:text-[#C41820]"
                          >
                            {link.label}
                            <ArrowUpRight className="h-4 w-4 text-[#A3A6AB]" />
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              <div className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
                <p className="flex items-center gap-2 text-[12px] font-semibold text-[#404145]">
                  <ShieldCheck className="h-4 w-4 text-[#E11D25]" />
                  Fixed price. Escrow protected.
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-[#7A7D82]">
                  Vetted technologists for websites, apps, AI and tech support.
                </p>
              </div>
            </nav>

            <div className="shrink-0 space-y-2 border-t border-[#E4E5E7] p-5">
              {/* <button
                type="button"
                onClick={() => goAuth("signup", "customer")}
                className="flex h-11 w-full items-center justify-center rounded-full bg-[#222325] text-[14px] font-bold text-white transition hover:bg-[#111111]"
              >
                Hire tech talent
              </button> */}
              <button
                type="button"
                onClick={() => goAuth("signup", "provider")}
                className="flex h-11 w-full items-center justify-center rounded-full border border-[#D8DADE] bg-white text-[14px] font-bold text-[#222325] transition hover:border-[#222325]"
              >
                Offer services
              </button>
              <button
                type="button"
                onClick={() => goAuth("login")}
                className="w-full py-1.5 text-center text-[13px] font-semibold text-[#62646A] transition hover:text-[#222325]"
              >
                Already have an account? Sign in
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
