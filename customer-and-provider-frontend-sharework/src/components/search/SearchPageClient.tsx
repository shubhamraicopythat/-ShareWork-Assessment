"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, FolderOpen, MapPin, Star } from "lucide-react";
import Logo from "@/components/Logo";
import LocaleSwitcher from "@/components/i18n/LocaleSwitcher";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { ErrorNote, Spinner } from "@/components/app/ui";
import {
  initials,
  presetAvatar,
  providerHeadline,
  publicProviderName,
  type DiscoveryProvider,
  GIG_CATEGORIES,
  TALENT_CATEGORY,
} from "@/lib/express";
import { hasHourlyRate } from "@/lib/express";
import HireProviderModal from "@/components/HireProviderModal";
import { startConversation } from "@/lib/chat";
import { VerifiedBadge } from "@/components/app/VerifiedBadge";
import CategorySelect from "@/components/search/CategorySelect";
import PublicProviderProfile from "@/components/search/PublicProviderProfile";
import TalentDirectory from "@/components/search/TalentDirectory";
import TalentFilters from "@/components/search/TalentFilters";
import { useAsync } from "@/lib/use-async";
import { fetchSearchPage, type TalentFilters as TalentFilterValues } from "@/lib/search";
import { fetchTalentResume } from "@/lib/talent";
import { openStoredFile } from "@/lib/files";
import { rememberChatTarget } from "@/lib/chat-target";
import { providerIdFromSearch, providerProfilePath, rememberProviderTarget } from "@/lib/provider-link";
import { useSessionState } from "@/components/session/use-session";
import InlineAuthModal from "@/components/auth/InlineAuthModal";
import type { AuthDestination } from "@/components/auth/AuthForm";
import { persistWorkspaceExtra, persistWorkspaceScreen, persistWorkspaceView } from "@/lib/spa-session";

function SearchBar({
  value,
  onChange,
  onSubmit,
  busy,
  placeholder = "Search Website Development, Mobile App Development, Data Analytics...",
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (query: string) => void;
  busy: boolean;
  placeholder?: string;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(value.trim());
  };

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex h-[54px] w-full max-w-[700px] items-center rounded-full border border-[#E4E5E7] bg-white p-[5px] shadow-[0_10px_30px_rgba(0,0,0,0.07)] transition focus-within:border-[#BFC1C5] sm:mt-2 sm:h-[60px] sm:p-[6px] lg:mt-4 lg:h-[65px]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-3 sm:gap-3 sm:pl-5">
        <SearchIcon />

        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label="Search for services"
          className="min-w-0 w-full bg-transparent pr-1 text-[12px] text-[#222325] outline-none placeholder:text-[#95979D] sm:pr-2 sm:text-[14px] lg:text-[16px]"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="flex h-full shrink-0 items-center justify-center rounded-full bg-[#111111] px-4 text-[12px] font-bold text-white transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-[105px] sm:px-6 sm:text-[14px] lg:min-w-[120px] lg:px-8 lg:text-[16px]"
      >
        {busy ? "…" : "Search"}
      </button>
    </form>
  );
}

function SearchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-[#95979D]"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function ProviderCard({
  provider,
  onViewProfile,
  onHire,
}: {
  provider: DiscoveryProvider;
  onViewProfile: (provider: DiscoveryProvider) => void;
  onHire: (provider: DiscoveryProvider) => void;
}) {
  const { formatMoney } = useLocale();
  const name = publicProviderName(provider.name);
  const headline = providerHeadline(provider.title);
  const location = provider.location?.trim();
  const rating = Number(provider.rating) || 0;
  const reviews = Number(provider.reviewsCount) || 0;
  const portfolioProjects = Number(provider.portfolioProjects) || 0;
  const bio = provider.bio?.trim();
  const hourlyEnabled = hasHourlyRate(provider.hourlyPricing);
  const projectEnabled = provider.projectPricingEnabled !== false;
  const hourlyRate = Number(provider.hourlyPricing?.rate) || 0;

  // A narrow card only has room for a few chips; the rest fold into "+N".
  const skills = (provider.skills ?? []).filter((skill) => skill.trim());
  const visibleSkills = skills.slice(0, 3);
  const hiddenSkills = skills.length - visibleSkills.length;

  return (
    <article className="group flex h-full min-w-0 flex-col rounded-2xl border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition duration-200 hover:border-[#D6D7DB] hover:shadow-[0_12px_28px_rgba(0,0,0,0.09)]">
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <div
            className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-zinc-900 text-[16px] font-bold text-white"
            style={{ background: presetAvatar(provider.avatar) ? "transparent" : undefined }}
          >
            {presetAvatar(provider.avatar) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={presetAvatar(provider.avatar) as string} alt="" className="h-full w-full object-cover" />
            ) : (
              initials(name)
            )}
          </div>
          {provider.onlineStatus === "online" && (
            <span
              title="Online now"
              className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#14A800]"
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-[16px] font-extrabold leading-tight tracking-[-0.01em] text-[#111827]">
              {name}
            </h3>
            {provider.isVerified ? <VerifiedBadge className="h-[15px] w-[15px]" /> : null}
          </div>
          {location ? (
            <p className="mt-1 flex items-center gap-1 truncate text-[12px] text-[#6B7280]">
              <MapPin size={12} className="shrink-0 text-[#95979D]" aria-hidden="true" />
              <span className="truncate">{location}</span>
            </p>
          ) : null}
        </div>
      </div>

      {headline ? (
        <p className="mt-3 line-clamp-2 text-[12.5px] leading-snug text-[#1F2937]">{headline}</p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#62646A]">
        <span className="inline-flex items-center gap-1">
          <Star size={13} className="text-[#F5A623]" fill="#F5A623" aria-hidden="true" />
          <span className="font-bold text-[#111827]">{rating.toFixed(1)}</span>
          <span>({reviews > 0 ? `${reviews} review${reviews === 1 ? "" : "s"}` : "No reviews"})</span>
        </span>
        <span aria-hidden="true" className="h-3 w-px bg-[#E4E5E7]" />
        <span className="inline-flex items-center gap-1">
          <FolderOpen size={12} className="text-[#95979D]" aria-hidden="true" />
          <span className="font-semibold text-[#111827]">{portfolioProjects}</span>
          <span>project{portfolioProjects === 1 ? "" : "s"}</span>
        </span>
      </div>

      {skills.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {visibleSkills.map((skill) => (
            <span
              key={skill}
              className="max-w-full truncate rounded-full bg-[#F1F1F4] px-2.5 py-1 text-[11px] font-medium text-[#222325]"
            >
              {skill}
            </span>
          ))}
          {hiddenSkills > 0 ? (
            <span className="rounded-full bg-[#F1F1F4] px-2.5 py-1 text-[11px] font-medium text-[#222325]">
              +{hiddenSkills}
            </span>
          ) : null}
        </div>
      ) : null}

      {bio ? <p className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-[#6B7280]">{bio}</p> : null}

      <div className="mt-auto border-t border-[#EDEDF0] pt-3">
        <div className="space-y-1.5">
          {hourlyEnabled ? (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#7A7D85]">
                Hourly
              </span>
              <span className="text-[16px] font-extrabold leading-none text-[#111827]">
                {formatMoney(hourlyRate)}
                <span className="text-[11px] font-semibold text-[#62646A]">/hour</span>
              </span>
            </div>
          ) : null}
          {projectEnabled ? (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#7A7D85]">
                Project pricing
              </span>
              <span
                className={
                  hourlyEnabled
                    ? "text-[12.5px] font-bold text-[#111827]"
                    : "text-[18px] font-extrabold leading-none text-[#111827]"
                }
              >
                Starting at {formatMoney(provider.startingPrice ?? 0)}
              </span>
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          {hourlyEnabled ? (
            <button
              type="button"
              onClick={() => onHire(provider)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#222325] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#222325] transition-colors hover:bg-[#222325] hover:text-white"
            >
              Hire
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onViewProfile(provider)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#111111] px-3.5 py-2 text-[12.5px] font-bold text-white shadow-[0_3px_10px_rgba(0,0,0,0.22)] transition-colors hover:bg-[#333333]"
          >
            View profile
            <ArrowRight size={14} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
export default function SearchPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialCategory = searchParams.get("category") ?? "";
  const engagement = searchParams.get("engagement") ?? "";
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [subcategory, setSubcategory] = useState("");
  const [page, setPage] = useState(1);
  const [authOpen, setAuthOpen] = useState(false);
  const [hireTarget, setHireTarget] = useState<DiscoveryProvider | null>(null);
  const [hireError, setHireError] = useState<string | null>(null);
  const [talentFilters, setTalentFilters] = useState<TalentFilterValues>({});
  const [resumeTarget, setResumeTarget] = useState<DiscoveryProvider | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // A shared profile link (/providers/<id>) lands here for signed-out visitors.
  const deepLinkId = providerIdFromSearch(searchParams.toString());
  const session = useSessionState();

  // Signed-in visitors go straight to the full profile instead of the search list;
  // everyone else gets the public profile here.
  const publicProfileId = deepLinkId && !session ? deepLinkId : "";

  useEffect(() => {
    if (deepLinkId && session) {
      rememberProviderTarget(deepLinkId);
      router.replace("/");
    }
  }, [deepLinkId, router, session]);

  const isTalentCategory = category === TALENT_CATEGORY;
  const search = useAsync(
    () =>
      fetchSearchPage(
        submittedQuery,
        page,
        category,
        subcategory,
        engagement,
        {
          ...(isTalentCategory ? talentFilters : {}),
        },
      ),
    [
      submittedQuery,
      page,
      category,
      subcategory,
      engagement,
      isTalentCategory,
      talentFilters.minExperience,
      talentFilters.location,
      talentFilters.employment,
      talentFilters.availability,
    ],
  );

  // Debounced live search as the user types.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setPage(1);
      setSubmittedQuery(query.trim());
    }, 350);
    return () => window.clearTimeout(handle);
  }, [query]);

  const categories = search.data?.categories ?? [];
  const categoryCounts = Object.fromEntries(
    categories.map((item) => [item.name, item.providers]),
  );
  const providers = search.data?.providers ?? [];
  const total = search.data?.total ?? 0;
  const PAGE_SIZE = 12;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const heading =
    engagement === "hourly"
      ? "Hourly tech talent"
      : isTalentCategory
        ? "Hire Tech Talent"
        : submittedQuery
          ? `Results for “${submittedQuery}”`
          : "Browse experts";

  const runSearch = (nextQuery: string) => {
    setQuery(nextQuery);
    setSubmittedQuery(nextQuery);
    setPage(1);
    setCategory("");
    setSubcategory("");
  };

  const selectCategory = (name: string, sub = "") => {
    setCategory(name);
    setSubcategory(sub);
    setPage(1);
  };

  // Signing in happens here, on top of the page the visitor is already reading,
  // instead of bouncing them to the landing page and back.
  const signInToChat = (provider: DiscoveryProvider) => {
    rememberChatTarget({ providerId: provider.id });
    if (session) {
      router.push("/?auth=login");
      return;
    }
    setAuthOpen(true);
  };

  // Once authenticated, hand the visitor straight to the destination the chat
  // request resolved to, restoring the workspace state the app would have set.
  const finishAuth = (destination: AuthDestination) => {
    setAuthOpen(false);
    if (resumeTarget) {
      const pending = resumeTarget;
      setResumeTarget(null);
      if (destination.kind === "home" && destination.role === "customer") {
        void downloadCandidateResume(pending);
      }
    }
    if (destination.kind === "messages") {
      persistWorkspaceView("messages");
      persistWorkspaceScreen("app");
      persistWorkspaceExtra({ inboxName: destination.conversationId });
      router.push("/");
      return;
    }
    if (destination.kind === "provider") {
      rememberProviderTarget(destination.providerId);
      router.push("/");
      return;
    }
    router.push("/");
  };

  // "View profile" opens the provider's page: their workspace profile when
  // signed in, this public profile when not.
  const openProfile = (provider: DiscoveryProvider) => {
    const path = providerProfilePath(provider.id);
    if (path) {
      router.push(path);
      return;
    }
    signInToChat(provider);
  };

  // Hourly providers open the engagement chooser. Signing in first keeps the
  // request attached to a customer account.
  const openHire = (provider: DiscoveryProvider) => {
    if (!hasHourlyRate(provider.hourlyPricing)) return;
    if (!session) {
      rememberChatTarget({ providerId: provider.id });
      setAuthOpen(true);
      return;
    }
    setHireError(null);
    setHireTarget(provider);
  };

  const downloadCandidateResume = async (provider: DiscoveryProvider) => {
    setResumeError(null);
    try {
      const file = await fetchTalentResume(provider.id);
      await openStoredFile(file);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : "Could not open that resume.");
    }
  };

  const openCandidateResume = (provider: DiscoveryProvider) => {
    if (!session) {
      setResumeTarget(provider);
      setAuthOpen(true);
      return;
    }
    if (session.user.role !== "customer") {
      setResumeError("Sign in with a customer account to view candidate resumes.");
      return;
    }
    void downloadCandidateResume(provider);
  };

  const contactCandidate = async (provider: DiscoveryProvider) => {
    if (!session) {
      rememberChatTarget({ providerId: provider.id });
      setAuthOpen(true);
      return;
    }
    if (session.user.role !== "customer") {
      setHireError("Sign in with a customer account to contact candidates.");
      return;
    }
    try {
      const res = await startConversation(provider.id);
      persistWorkspaceView("messages");
      persistWorkspaceScreen("app");
      persistWorkspaceExtra({ inboxName: res.conversation.id });
      router.push("/");
    } catch (err) {
      setHireError(err instanceof Error ? err.message : "Could not contact this candidate.");
    }
  };

  // Project-based hiring keeps the existing flow: chat first, agreement next.
  const hireProject = async () => {
    if (!hireTarget) return;
    const target = hireTarget;
    setHireTarget(null);
    try {
      const res = await startConversation(target.id);
      persistWorkspaceView("messages");
      persistWorkspaceScreen("app");
      persistWorkspaceExtra({ inboxName: res.conversation.id });
      router.push("/");
    } catch (err) {
      setHireError(err instanceof Error ? err.message : "Could not start the conversation.");
    }
  };

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalPages));
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      className="min-h-screen bg-white text-zinc-900"
      style={{ fontFamily: "Macan, Work Sans, Inter, sans-serif" }}
    >
      <header className="sticky top-0 z-50 border-b border-[#E4E5E7] bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center justify-between gap-4 px-4 md:px-8">
          <Link href="/" aria-label="ShareWork — home" className="shrink-0">
            <Logo />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <LocaleSwitcher showLabel />
            <Link
              href="/"
              className="rounded-full border border-[#222325] bg-white px-4 py-1.5 text-[10px] md:text-[12px] font-bold text-[#222325] transition hover:bg-[#222325] hover:text-white"
            >
              Back to home
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 pb-16 md:px-8">
        {publicProfileId ? (
          <PublicProviderProfile
            id={publicProfileId}
            onBack={() => router.push("/search")}
            onChat={signInToChat}
            onHire={openHire}
            onResume={openCandidateResume}
          />
        ) : (
          <>
        <section className="pt-5">
          <SearchBar
            value={query}
            onChange={setQuery}
            onSubmit={runSearch}
            busy={search.loading}
            placeholder={
              isTalentCategory
                ? "Search candidates by name, title or skill…"
                : "Search Website Development, Mobile App Development, Data Analytics..."
            }
          />

          {engagement === "hourly" ? (
            <div className="mt-5 rounded-[12px] border border-[#E4E5E7] bg-[#F7F8FA] px-4 py-3">
              <p className="text-[13px] font-bold text-[#222325]" lang="en">
                Hourly tech talent
              </p>
              <p className="mt-0.5 text-[12px] text-[#62646A]" lang="en">
                Every category, billed by the hour. Request a provider and approve the hours worked.
              </p>
            </div>
          ) : null}

          {search.loading && categories.length === 0 ? (
            <div className="mt-10 flex items-center justify-center gap-2 text-[13px] text-[#95979D]">
              <Spinner className="h-4 w-4" />
              Loading categories…
            </div>
          ) : (
            <CategorySelect
              options={GIG_CATEGORIES}
              counts={categoryCounts}
              active={category}
              activeSubcategory={subcategory}
              onSelect={selectCategory}
            />
          )}

          {isTalentCategory ? (
            <TalentFilters
              value={talentFilters}
              onChange={(next) => {
                setTalentFilters(next);
                setPage(1);
              }}
            />
          ) : null}
        </section>

        <section ref={resultsRef} className="mt-12 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#222325]">{heading}</h1>
            {!search.loading && !search.error ? (
              <p className="text-[13px] text-[#95979D]">
                {total} expert{total === 1 ? "" : "s"}
                {category ? ` in ${category}` : ""}
                {subcategory ? ` › ${subcategory}` : ""}
              </p>
            ) : null}
          </div>

          {search.error ? <ErrorNote error={search.error} /> : null}
          {hireError ? <ErrorNote error={new Error(hireError)} /> : null}
          {resumeError ? <ErrorNote error={new Error(resumeError)} /> : null}

          {search.loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-[#95979D]">
              <Spinner className="h-4 w-4" />
              Searching experts…
            </div>
          ) : providers.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[#E4E5E7] bg-[#FAFAFA] px-6 py-14 text-center">
              <p className="text-[14px] font-semibold text-[#222325]">
                {isTalentCategory ? "No candidates match these filters." : "No experts match this search."}
              </p>
              <p className="mt-1 text-[13px] text-[#62646A]">
                {isTalentCategory
                  ? "Try another skill, experience level, location or availability."
                  : "Try a different keyword or pick a popular category."}
              </p>
            </div>
          ) : isTalentCategory ? (
            <TalentDirectory
              providers={providers}
              canContact={!session || session.user.role === "customer"}
              onViewProfile={openProfile}
              onContact={contactCandidate}
              onResume={openCandidateResume}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {providers.map((provider) => (
                <ProviderCard
                  key={provider.id}
                  provider={provider}
                  onViewProfile={openProfile}
                  onHire={openHire}
                />
              ))}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="rounded-[4px] border border-[#E4E5E7] bg-white px-4 py-2 text-[13px] font-semibold text-[#222325] transition hover:bg-[#F5F5F5] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-[13px] text-[#62646A]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className="rounded-[4px] border border-[#E4E5E7] bg-white px-4 py-2 text-[13px] font-semibold text-[#222325] transition hover:bg-[#F5F5F5] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}
        </section>
          </>
        )}
      </main>

      {hireTarget ? (
        <HireProviderModal
          provider={hireTarget}
          onClose={() => setHireTarget(null)}
          onProjectHire={hireProject}
        />
      ) : null}

      {authOpen ? (
        <InlineAuthModal
          onClose={() => setAuthOpen(false)}
          onEnter={finishAuth}
        />
      ) : null}
    </div>
  );
}
