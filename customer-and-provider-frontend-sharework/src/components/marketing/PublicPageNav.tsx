"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES: { label: string; href: string }[] = [
  { label: "All services", href: "/services" },
  { label: "For business", href: "/business" },
  { label: "About", href: "/about" },
  { label: "Payments", href: "/payments" },
  { label: "Guides", href: "/guides" },
  { label: "FAQ", href: "/faq" },
  { label: "Grievance", href: "/grievance" },
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
];

/**
 * Compact switcher for the signed-out information pages, so visitors can move
 * between services, business, help and legal content without the footer.
 */
export default function PublicPageNav() {
  const pathname = usePathname() ?? "";
  const listRef = useRef<HTMLDivElement>(null);

  const activeHref = PAGES.map((page) => page.href)
    .filter(
      (href) => pathname === href || pathname.startsWith(`${href}/`),
    )
    .sort((a, b) => b.length - a.length)[0];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    // Keep the selected pill on screen on small viewports. Only the strip's own
    // scrollLeft changes, so the page never jumps vertically.
    const centerActive = () => {
      const active = list.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;

      const listBox = list.getBoundingClientRect();
      const pillBox = active.getBoundingClientRect();
      const offset =
        pillBox.left - listBox.left - (listBox.width - pillBox.width) / 2;

      if (Math.abs(offset) >= 1) list.scrollLeft += offset;
    };

    centerActive();
    const frame = window.requestAnimationFrame(centerActive);

    // Late webfonts can reflow the strip after hydration; center once more.
    let cancelled = false;
    document.fonts?.ready
      .then(() => {
        if (!cancelled) centerActive();
      })
      .catch(() => {
        /* Centering is cosmetic; keep the nav usable if fonts fail. */
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [activeHref]);

  return (
    <nav
      aria-label="ShareWork information pages"
      className="sticky top-[70px] z-40 border-b border-[#E4E5E7] bg-white/95 backdrop-blur"
    >
      <div
        ref={listRef}
        className="no-scrollbar mx-auto flex max-w-[1120px] items-center gap-1 overflow-x-auto px-3 py-2 md:px-8"
      >
        <span className="hidden shrink-0 pr-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9B9EA3] sm:block">
          Explore
        </span>

        {PAGES.map((page) => {
          const active = page.href === activeHref;

          return (
            <Link
              key={page.href}
              href={page.href}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                active
                  ? "bg-[#111111] text-white"
                  : "text-[#5F6165] hover:bg-[#F4F4F5] hover:text-[#111111]"
              }`}
            >
              {page.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
