import type { ReactNode } from "react";
import Header from "@/components/landing/Header";
import Footer from "@/components/landing/Footer";
import PublicPageNav from "./PublicPageNav";

/** Shared shell for standalone marketing pages outside the app shell. */
export function MarketingPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-zinc-900">
      <Header />
      <PublicPageNav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-[#E4E5E7] bg-[#FAFAFA]">
      <div className="mx-auto max-w-[1120px] px-4 pb-9 pt-8 md:px-8 md:pb-12 md:pt-11">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#E11D25] sm:text-[11px]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E11D25]" />
          {eyebrow}
        </p>
        <h1 className="mt-2.5 max-w-[860px] text-[30px] font-extrabold leading-[1.06] tracking-[-0.045em] text-[#111111] sm:text-[38px] md:text-[46px]">
          {title}
        </h1>
        {description ? (
          <div className="mt-3.5 max-w-[700px] text-[13.5px] leading-[1.7] text-[#62646A] sm:text-[15px]">
            {description}
          </div>
        ) : null}
        {children ? <div className="mt-5">{children}</div> : null}
      </div>
    </section>
  );
}

export function Section({
  id,
  tone = "white",
  children,
}: {
  id?: string;
  tone?: "white" | "muted" | "dark";
  children: ReactNode;
}) {
  const toneClass =
    tone === "dark"
      ? "bg-[#0B0C0B] text-white"
      : tone === "muted"
        ? "bg-[#FAFAFA] text-[#111111]"
        : "bg-white text-[#111111]";

  return (
    <section id={id} className={`scroll-mt-28 ${toneClass}`}>
      <div className="mx-auto max-w-[1120px] px-4 py-10 md:px-8 md:py-14">
        {children}
      </div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  center = false,
  dark = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  center?: boolean;
  dark?: boolean;
}) {
  return (
    <div className={center ? "mx-auto max-w-[720px] text-center" : "max-w-[720px]"}>
      {eyebrow ? (
        <p
          className={`text-[10px] font-bold uppercase tracking-[0.18em] sm:text-[11px] ${
            dark ? "text-[#F7B9BC]" : "text-[#E11D25]"
          }`}
        >
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={`mt-2 text-[23px] font-extrabold leading-[1.12] tracking-[-0.035em] sm:text-[29px] ${
          dark ? "text-white" : "text-[#111111]"
        }`}
      >
        {title}
      </h2>
      {description ? (
        <p
          className={`mt-2.5 text-[13.5px] leading-[1.7] sm:text-[14.5px] ${
            dark ? "text-white/65" : "text-[#62646A]"
          }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}
