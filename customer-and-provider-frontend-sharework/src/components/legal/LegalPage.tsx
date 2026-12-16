import Link from "next/link";
import { ArrowUpRight, Mail, ShieldCheck } from "lucide-react";
import {
  MarketingPage,
  PageHero,
  Section,
} from "@/components/marketing/MarketingPage";
import {
  FAQ_ITEMS,
  SUPPORT_EMAIL,
  type FaqEntry,
  type LegalDoc,
} from "@/lib/legal-content";

type LegalKind = "faq" | "privacy" | "terms";

const LEGAL_LINKS: { id: LegalKind; label: string; href: string }[] = [
  { id: "faq", label: "FAQ", href: "/faq" },
  { id: "terms", label: "Terms", href: "/terms" },
  { id: "privacy", label: "Privacy", href: "/privacy" },
];

function LegalNav({ current }: { current: LegalKind }) {
  return (
    <nav aria-label="Legal documents" className="flex flex-wrap gap-2">
      {LEGAL_LINKS.map((link) => {
        const active = link.id === current;

        return (
          <Link
            key={link.id}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
              active
                ? "border-[#222325] bg-[#222325] text-white"
                : "border-[#E4E5E7] bg-white text-[#404145] hover:border-[#222325] hover:text-[#111111]"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function sectionId(index: number) {
  return `legal-section-${index + 1}`;
}

function DocBody({ doc }: { doc: LegalDoc }) {
  return (
    <article className="min-w-0 rounded-xl border border-[#E4E5E7] bg-white p-5 sm:p-7">
      <div className="space-y-6">
        {doc.sections.map((section, index) => (
          <section
            key={`${section.heading}-${index}`}
            id={sectionId(index)}
            className="scroll-mt-28"
          >
            {section.heading ? (
              <h2 className="text-[15px] font-bold leading-snug tracking-[-0.01em] text-[#111111]">
                {section.heading}
              </h2>
            ) : null}

            {section.paragraphs?.map((paragraph, i) => (
              <p
                key={i}
                className="mt-2 text-[13.5px] leading-[1.75] text-[#404145]"
              >
                {paragraph}
              </p>
            ))}

            {section.bullets ? (
              <ul className="mt-2.5 space-y-1.5">
                {section.bullets.map((bullet, i) => (
                  <li
                    key={i}
                    className="flex gap-2.5 text-[13.5px] leading-[1.7] text-[#404145]"
                  >
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#E11D25]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      {doc.acceptance ? (
        <div className="mt-6 rounded-lg border border-[#E4E5E7] bg-[#FAFAFA] p-4">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#62646A]">
            Acceptance
          </h2>
          <p className="mt-1.5 text-[13px] leading-[1.7] text-[#404145]">
            {doc.acceptance}
          </p>
        </div>
      ) : null}

      <p className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#F0F0F1] pt-4 text-[12.5px] text-[#62646A]">
        Questions about this document? Email{" "}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-semibold text-[#E11D25] underline underline-offset-2"
        >
          {SUPPORT_EMAIL}
        </a>
      </p>
    </article>
  );
}

export function LegalPage({
  doc,
  current,
}: {
  doc: LegalDoc;
  current: "privacy" | "terms";
}) {
  const headings = doc.sections
    .map((section, index) => ({ heading: section.heading, id: sectionId(index) }))
    .filter((entry) => Boolean(entry.heading));

  return (
    <MarketingPage>
      <PageHero
        eyebrow="ShareWork legal"
        title={doc.title}
        description={doc.intro}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <LegalNav current={current} />
          <p className="text-[12px] text-[#8A8D92]">{doc.updated}</p>
        </div>
      </PageHero>

      <Section>
        <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden lg:block">
            <nav
              aria-label="On this page"
              className="sticky top-[130px] space-y-1"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9B9EA3]">
                On this page
              </p>
              <ul className="mt-2 space-y-1 border-l border-[#E4E5E7]">
                {headings.map((entry) => (
                  <li key={entry.id}>
                    <a
                      href={`#${entry.id}`}
                      className="-ml-px block border-l border-transparent py-1 pl-3 text-[12px] leading-snug text-[#62646A] transition hover:border-[#C41820] hover:text-[#111111]"
                    >
                      {entry.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <div className="min-w-0">
            {headings.length > 1 ? (
              <details className="mb-4 rounded-xl border border-[#E4E5E7] bg-white p-4 lg:hidden">
                <summary className="cursor-pointer list-none text-[12px] font-bold uppercase tracking-[0.14em] text-[#62646A]">
                  On this page
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {headings.map((entry) => (
                    <li key={entry.id}>
                      <a
                        href={`#${entry.id}`}
                        className="block text-[12.5px] leading-snug text-[#404145]"
                      >
                        {entry.heading}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            <DocBody doc={doc} />
          </div>
        </div>
      </Section>
    </MarketingPage>
  );
}

export function FaqPage({ items = FAQ_ITEMS }: { items?: FaqEntry[] }) {
  return (
    <MarketingPage>
      <PageHero
        eyebrow="Support"
        title="Frequently asked questions"
        description="Everything you need to know about fixed prices, escrow, verification, hiring and the no-contact policy."
      >
        <LegalNav current="faq" />
      </PageHero>

      <Section>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-8">
          <div className="divide-y divide-[#F0F0F1] overflow-hidden rounded-xl border border-[#E4E5E7] bg-white">
            {items.map((item, index) => (
              <details
                key={item.question}
                className="group px-4 sm:px-5"
                open={index === 0}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[13.5px] font-bold text-[#111111] marker:content-none">
                  <span>{item.question}</span>
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] text-[14px] leading-none text-[#62646A] transition group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <div className="pb-4 pr-8">
                  {item.answer.map((paragraph, i) => (
                    <p
                      key={i}
                      className="mt-1 text-[13px] leading-[1.7] text-[#404145]"
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              </details>
            ))}
          </div>

          <aside className="h-fit rounded-xl bg-[#0B0C0B] p-5 text-white">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F7B9BC]">
              <ShieldCheck className="h-4 w-4" />
              Still need help?
            </p>
            <p className="mt-2 text-[13px] leading-[1.7] text-white/65">
              Email support and we reply within 24 hours. For a formal
              complaint, use the grievance page.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-[#E11D25] px-4 text-[12.5px] font-bold text-white transition hover:bg-[#C41820]"
            >
              <Mail className="h-3.5 w-3.5" />
              {SUPPORT_EMAIL}
            </a>
            <Link
              href="/grievance"
              className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-white/70 transition hover:text-white"
            >
              Grievance redressal
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </aside>
        </div>
      </Section>
    </MarketingPage>
  );
}
