"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  AI_COMING_SOON,
  AI_SERVICES,
  SERVICE_IMPACT,
  WHY_SHAREWORK,
} from "@/lib/site-content";
import { useOptionalSpaNav } from "@/components/app/SpaNav";
import { useSessionState } from "@/components/session/use-session";
import {
  persistWorkspaceScreen,
  persistWorkspaceView,
  rememberPendingView,
} from "@/lib/spa-session";
import { getAccessToken } from "@/lib/token";

/**
 * Opens the project gallery, asking signed-out visitors to sign in first.
 * Signing in returns them to the gallery they asked for.
 */
function ViewProjectsButton() {
  const router = useRouter();
  const spa = useOptionalSpaNav();
  const session = useSessionState();

  const openGallery = () => {
    if (spa) {
      spa.setView("gallery");
      return;
    }
    persistWorkspaceView("gallery");
    persistWorkspaceScreen("app");
    router.push("/");
  };

  const handleClick = () => {
    // A stored token can land before the session finishes loading; treating that
    // as signed in keeps returning visitors out of the sign-in form.
    const signedIn =
      Boolean(session) || (session === undefined && Boolean(getAccessToken()));

    if (signedIn) {
      openGallery();
      return;
    }

    rememberPendingView("gallery");
    if (spa) {
      spa.goAuth("login");
      return;
    }
    router.push("/?auth=login");
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-[10px] font-semibold text-white/70 transition-all duration-300 hover:border-[#C41820] hover:bg-[#C41820] hover:text-white sm:text-[11px]"
    >
      View projects
      <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
    </button>
  );
}

export function WhyShareWork() {
  return (
    <section id="why-sharework" className="scroll-mt-24 bg-white">
      <div className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
        {/* Section heading */}
        <div className="mx-auto max-w-[760px] text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E11D25] sm:text-[11px]">
            Why ShareWork
          </p>

          <h2 className="mt-3 text-[27px] font-extrabold leading-[1.08] tracking-[-0.045em] text-[#111111] sm:text-[36px]">
            A simpler way to get technology done.
          </h2>

          <p className="mx-auto mt-3 max-w-[680px] text-[13px] leading-[1.65] text-[#62646A] sm:mt-4 sm:text-[15px]">
            Every part of the experience is designed to make hiring clear,
            safe and fair for both sides.
          </p>
        </div>

        {/* Feature grid */}
        <div className="mx-auto mt-8 grid max-w-[1200px] grid-cols-2 gap-2.5 sm:gap-3 lg:mt-10 lg:grid-cols-3 lg:gap-4">
          {WHY_SHAREWORK.map((item, index) => (
            <article
              key={item.title}
              className="group relative overflow-hidden rounded-xl border border-[#E5E5E7] bg-[#FAFAFA] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#C41820]/30 hover:bg-white hover:shadow-[0_12px_35px_rgba(17,17,17,0.06)] sm:rounded-2xl sm:p-4 lg:p-5"
            >
              {/* Background number */}
              <span className="pointer-events-none absolute -right-1 -top-3 text-[58px] font-black leading-none text-[#E11D25]/[0.045] sm:text-[72px]">
                {String(index + 1).padStart(2, "0")}
              </span>

              <div className="relative flex gap-2.5 sm:gap-3.5">
                {/* Check icon */}
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E11D25] text-white sm:h-7 sm:w-7">
                  <Check
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                    strokeWidth={3}
                  />
                </span>

                {/* Content */}
                <div className="min-w-0">
                  <h3 className="text-[12px] font-bold leading-[1.25] tracking-[-0.015em] text-[#111111] sm:text-[14px] lg:text-[15px]">
                    {item.title}
                  </h3>

                  <p className="mt-1 text-[10px] leading-[1.45] text-[#62646A] sm:text-[11px] sm:leading-[1.5] lg:text-[12px]">
                    {item.body}
                  </p>
                </div>
              </div>

              {/* Bottom accent */}
              <span className="absolute bottom-0 left-0 h-[2px] w-0 bg-[#E11D25] transition-all duration-300 group-hover:w-full" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ServiceImpact() {
  const featuredServices = SERVICE_IMPACT.slice(0, 4);

  return (
    <section
      id="service-impact"
      className="scroll-mt-24 bg-[#050505] text-white"
    >
      <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 sm:py-16 lg:px-12 lg:py-24">
        {/* Header */}
        <div className="grid grid-cols-[1fr_auto] items-end gap-4 sm:gap-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E11D25] sm:text-[11px]">
              Impact by service
            </p>

            <h2 className="mt-3 text-[44px] font-medium leading-[0.95] tracking-[-0.06em] sm:text-[64px] lg:text-[88px]">
              Services
            </h2>
          </div>

          <span className="pb-1 text-[38px] font-medium leading-none tracking-[-0.06em] text-white sm:text-[54px] lg:text-[72px]">
            ({String(SERVICE_IMPACT.length).padStart(2, "0")})
          </span>
        </div>

        {/* Featured Services */}
        <div className="mt-7">
          {featuredServices.map((item, index) => {
            const showProjectsButton =
              item.category === "Website Development" || item.category === "UI/UX Design";

            return (
              <article
                key={item.category}
                className="group border-t border-white/[0.14] py-7 sm:py-9 lg:py-11"
              >
                <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-20">
                  {/* Service information */}
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-[24px] font-medium leading-none tracking-[-0.04em] text-white sm:text-[30px] lg:text-[34px]">
                        {item.category}
                      </h3>
                    </div>

                    {/* Tags */}
                    <div className="mt-5 flex flex-wrap gap-2">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/[0.12] bg-white/[0.07] px-3 py-1.5 text-[10px] text-white/50 transition-all duration-300 group-hover:border-white/20 group-hover:text-white/70 sm:text-[11px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Project Gallery Button */}
                    {showProjectsButton && <ViewProjectsButton />}
                  </div>

                  {/* Image + description */}
                  <div className="lg:max-w-[650px]">
                    <div className="relative aspect-[16/8.5] w-full overflow-hidden rounded-xl bg-white/[0.05] sm:rounded-2xl">
                      <img
                        src={item.image}
                        alt={item.category}
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]"
                      />

                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
                    </div>

                    <p className="mt-4 max-w-[600px] text-[12px] leading-[1.7] text-white/45 sm:mt-5 sm:text-[13px] sm:leading-[1.75]">
                      {item.description}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Explore all services */}
        <div className="mt-3 flex justify-end border-t border-white/[0.14] pt-7 sm:pt-8">
          <Link
            href="/services"
            className="group inline-flex items-center gap-3 rounded-full border border-white/25 px-5 py-2.5 text-[11px] font-semibold text-white transition-all duration-300 hover:border-[#C41820] hover:bg-[#C41820] sm:text-[12px]"
          >
            Explore all services
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function AIEra() {
  return (
    <section id="ai-era" className="scroll-mt-24 bg-[#0B0C0B] text-white">
      <div className="mx-auto max-w-[1400px] px-4 py-14 md:px-8 md:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F7B9BC]">
              Built for the AI era
            </p>
            <h2 className="mt-3 max-w-[560px] text-[28px] font-extrabold leading-[1.08] tracking-[-0.04em] text-white sm:text-[36px]">
              AI is changing how software is built. ShareWork puts that power in
              everyone&apos;s hands.
            </h2>
            <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-white/65">
              For technologists: build real, reviewed work in AI, automation and
              modern stacks, and grow with the market.
            </p>
            <Link
              href="/search?category=AI%2FML"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#E11D25] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#C41820]"
            >
              Explore AI services
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-5">
              <h3 className="text-[14px] font-bold uppercase tracking-[0.12em] text-[#F7B9BC]">
                Services available
              </h3>
              <ul className="mt-4 space-y-3">
                {AI_SERVICES.map((service) => (
                  <li
                    key={service}
                    className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/80"
                  >
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E11D25]" />
                    {service}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-5">
              <h3 className="text-[14px] font-bold uppercase tracking-[0.12em] text-[#F7B9BC]">
                Coming to ShareWork
              </h3>
              <ul className="mt-4 space-y-3.5">
                {AI_COMING_SOON.map((item) => (
                  <li key={item.title}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-white">
                        {item.title}
                      </p>
                      <span className="rounded-full border border-white/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/55">
                        Coming soon
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-white/55">
                      {item.body}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function BusinessTeaser() {
  return (
    <section className="relative overflow-hidden bg-[#FAFAFA] px-4 py-8 md:px-8 md:py-24">

      <div className="relative mx-auto max-w-[1400px]">
        {/* Top divider */}
        <div className="mb-5 h-px w-full bg-[#E8E8E8] md:mb-14" />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-16">

          {/* CONTENT */}
          <div className="max-w-[850px]">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#991B1B] sm:text-[11px]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FDE9EA]">
                <Building2 className="h-3.5 w-3.5" />
              </span>

              ShareWork for Business
            </p>

            <h2 className="mt-5 max-w-[800px] text-[34px] font-extrabold leading-[1.02] tracking-[-0.055em] text-[#111111] sm:text-[44px] md:text-[52px] lg:text-[58px]">
              Technology partners for
              <span className="text-[#991B1B]"> growing teams </span>
              and large projects.
            </h2>

            <p className="mt-5 max-w-[650px] text-[13px] leading-[1.8] text-[#666666] sm:text-[15px]">
              From startups to established companies, ShareWork gives your
              business a dependable way to build, run and scale technology
              without long hiring cycles.
            </p>

            {/* BENEFITS */}
            <div className="mt-7 flex flex-wrap gap-x-7 gap-y-3">
              {[
                "Vetted teams",
                "Managed delivery",
                "Flexible engagement",
                "GST-ready billing",
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 text-[11px] font-semibold text-[#383838] sm:text-[12px]"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FDE9EA]">
                    <Check
                      className="h-3 w-3 text-[#991B1B]"
                      strokeWidth={3}
                    />
                  </span>

                  {item}
                </div>
              ))}
            </div>
          </div>

          {/* ACTIONS */}
          <div className="flex flex-col gap-3 sm:flex-row lg:min-w-[210px] lg:flex-col">

            <Link
              href="/business#contact"
              className="group inline-flex min-h-[52px] items-center justify-between rounded-full bg-[#222325] px-5 text-[12px] font-bold text-white transition-all duration-300 hover:bg-[#111111] hover:shadow-[0_12px_30px_rgba(0,0,0,0.12)]"
            >
              <span>Talk to us</span>

              <span className="ml-6 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-transform duration-300 group-hover:translate-x-0.5">
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={2.5}
                />
              </span>
            </Link>

            <Link
              href="/business"
              className="group inline-flex min-h-[52px] items-center justify-between rounded-full border border-[#D9D9D9] bg-transparent px-5 text-[12px] font-bold text-[#222325] transition-all duration-300 hover:border-[#222325] hover:bg-white"
            >
              <span>See business services</span>

              <ArrowUpRight
                className="h-4 w-4 text-[#777777] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={2}
              />
            </Link>

          </div>
        </div>

        {/* Bottom statement */}
        <div className="mt-12 flex items-center gap-3 md:mt-16">

          <p className="text-[9px] font-bold mx-auto sm:mx-0 uppercase tracking-[0.16em] text-[#999999]">
            Build better. Move faster. Scale with confidence.
          </p>
        </div>
      </div>
    </section>
  );
}
