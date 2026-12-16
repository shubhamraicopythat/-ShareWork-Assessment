"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Award,
  Briefcase,
  Clock,
  FileText,
  GraduationCap,
  Languages,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { useSession } from "@/components/session/use-session";
import { ErrorNote, Loader } from "@/components/app/ui";
import { VerifiedBadge } from "@/components/app/VerifiedBadge";
import {
  initials,
  isObjectId,
  presetAvatar,
  providerHeadline,
  publicProviderName,
  TALENT_CATEGORY,
  type ExpressGig,
  type ExpressProviderProfile,
  type ExpressUser,
} from "@/lib/express";
import { hasHourlyRate } from "@/lib/express";
import HireProviderModal from "@/components/HireProviderModal";
import { useSpaNav } from "@/components/app/SpaNav";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { publishChatResult, startConversation } from "@/lib/chat";
import { rememberChatTarget } from "@/lib/chat-target";
import { fileHref, openStoredFile } from "@/lib/files";
import { fetchTalentResume } from "@/lib/talent";
import ShareProfileLink from "@/components/app/ShareProfileLink";

type PublicProfileResponse = {
  user: ExpressUser;
  profile: ExpressProviderProfile | null;
  rating?: number;
  gigs?: ExpressGig[];
};

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-extrabold tracking-[-0.01em] text-[#111827]">{title}</h2>
        {hint ? <span className="text-[11.5px] font-medium text-zinc-400">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

export default function ProviderProfilePage({ id }: { id: string }) {
  const { formatMoney } = useLocale();
  const spa = useSpaNav();
  const session = useSession();
  const providerId = decodeURIComponent(id);
  const [chatError, setChatError] = useState<Error | null>(null);
  const [startingChat, setStartingChat] = useState(false);
  const [hireOpen, setHireOpen] = useState(false);
  const [resumeError, setResumeError] = useState<Error | null>(null);
  const remote = useAsync<PublicProfileResponse>(() => api(`/api/users/${providerId}/profile`), [providerId]);
  const gigsFeed = useAsync<{ gigs: ExpressGig[] }>(
    () => api(`/api/providers/${providerId}/gigs`),
    [providerId],
  );

  const user = remote.data?.user;
  const profile = remote.data?.profile;
  const gigs = gigsFeed.data?.gigs ?? remote.data?.gigs ?? [];
  // A customer only ever sees "First L."; the provider still sees their own full name.
  const seesProviderAsCustomer = session?.user.role === "customer" && session?.user.id !== providerId;
  const name = seesProviderAsCustomer
    ? publicProviderName(user?.name)
    : (user?.name ?? "Provider");
  const firstName = name.split(" ")[0] || "provider";
  const title = providerHeadline(profile?.title) || "Fixed price expert";
  const rating = profile?.rating ?? remote.data?.rating ?? 0;
  const reviews = profile?.reviewsCount ?? 0;
  const completedProjects = profile?.completedProjects ?? profile?.portfolioProjects ?? 0;
  const responseTime = Number(profile?.responseTime) || 0;
  const about = profile?.bio?.trim() || "No bio yet.";
  const skills = profile?.skills ?? [];
  const categories = profile?.categories ?? [];
  const subCategories = profile?.subCategories ?? [];
  const languages = profile?.languages ?? [];
  const hourlyEnabled = hasHourlyRate(profile?.hourlyPricing);
  const projectEnabled = profile?.projectPricingEnabled !== false;
  const hourlyRate = Number(profile?.hourlyPricing?.rate) || 0;
  const online = profile?.availability?.onlineStatus === "online";
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })
    : "";
  const canHire = session?.user.role === "customer" || !session;
  const isTalent = (profile?.categories ?? []).includes(TALENT_CATEGORY);
  const isInfluencer = categories.includes("Influencers Marketing");
  const influencer = profile?.influencer;
  const aiSkills = profile?.aiSkills ?? [];

  const openResume = async () => {
    setResumeError(null);
    if (session?.user.role !== "customer") {
      setResumeError(new Error("Sign in with a customer account to view resumes."));
      return;
    }
    try {
      const file = await fetchTalentResume(providerId);
      await openStoredFile(file);
    } catch (err) {
      setResumeError(err instanceof Error ? err : new Error("Could not open that resume."));
    }
  };

  const shots = gigs
    .flatMap((gig) =>
      (gig.portfolioImages ?? []).map((file) => ({
        src: fileHref(file),
        title: gig.title,
      })),
    )
    .filter((item): item is { src: string; title: string } => Boolean(item.src))
    .slice(0, 9);

  const startChatForProvider = async () => {
    const gigId = gigs[0]?.id && isObjectId(gigs[0].id) ? gigs[0].id : undefined;
    if (!session) {
      rememberChatTarget({ providerId, ...(gigId ? { gigId } : {}) });
      spa.goAuth("login");
      return;
    }
    setChatError(null);
    setStartingChat(true);
    try {
      const res = await startConversation(providerId, gigId);
      const outcome = publishChatResult(res);
      if (outcome.kind === "messages") {
        spa.setView("messages", { inboxName: outcome.conversationId });
      }
    } catch (err) {
      setChatError(err instanceof Error ? err : new Error("Could not start chat."));
    } finally {
      setStartingChat(false);
    }
  };

  if (remote.loading) return <Loader label="Loading provider…" />;
  if (remote.error) {
    return (
      <div className="p-6">
        <ErrorNote error={remote.error} />
      </div>
    );
  }
  if (!user) return <div className="p-6 text-[13px] text-zinc-500">Provider not found.</div>;

  return (
    <div className="mx-auto max-w-[1200px] p-4 pb-16 md:p-6">
      <button
        type="button"
        onClick={() => spa.setView("discover")}
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-500 transition hover:text-zinc-900"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        Back to Discover
      </button>

      <header className="relative mt-4 overflow-hidden rounded-[24px] border border-zinc-200 bg-white">
        <div className="h-20 bg-gradient-to-r from-[#EAF7E4] via-[#F5FAF1] to-[#EDF4FF] md:h-24" />
        <div className="px-5 pb-6 md:px-8 md:pb-7">
          <div className="-mt-11 flex flex-col gap-4 md:-mt-12 md:flex-row md:items-end md:gap-6">
            <div className="relative shrink-0 self-start">
              <div
                className="flex h-[92px] w-[92px] items-center justify-center overflow-hidden rounded-full border-4 border-white bg-zinc-900 text-[24px] font-bold text-white shadow-[0_6px_20px_rgba(17,24,39,0.16)] md:h-[104px] md:w-[104px] md:text-[28px]"
                style={{ background: presetAvatar(user.avatar) ? "transparent" : undefined }}
              >
                {presetAvatar(user.avatar) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={presetAvatar(user.avatar) as string} alt="" className="h-full w-full object-cover" />
                ) : user.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(name)
                )}
              </div>
              {online ? (
                <span
                  title="Online now"
                  className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-[3px] border-white bg-[#14A800]"
                />
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827] md:text-[30px]">
                  {name}
                </h1>
                {user.isVerified ? <VerifiedBadge className="h-5 w-5 md:h-6 md:w-6" /> : null}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    online ? "bg-[#EAF7E4] text-[#0F7A00]" : "bg-[#F1F2F4] text-[#62646A]"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-[#14A800]" : "bg-[#A1A3A9]"}`} />
                  {online ? "Available now" : "Offline"}
                </span>
              </div>

              <p className="mt-1.5 text-[14px] leading-snug text-zinc-700 md:text-[15.5px]">
                {title}
                {categories[0] ? <span className="text-zinc-400"> · {categories[0]}</span> : null}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-zinc-500 md:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <Star size={14} className="text-[#F5A623]" fill="#F5A623" aria-hidden="true" />
                  <span className="font-bold text-[#111827]">{Number(rating).toFixed(1)}</span>
                  <span>({reviews > 0 ? `${reviews} review${reviews === 1 ? "" : "s"}` : "No reviews yet"})</span>
                </span>
                <span aria-hidden="true" className="hidden h-3.5 w-px bg-zinc-300 sm:block" />
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase size={13} className="text-zinc-400" aria-hidden="true" />
                  <span className="font-semibold text-[#111827]">
                    {isTalent ? profile?.yearsOfExperience ?? 0 : completedProjects}
                  </span>{" "}
                  {isTalent ? "years" : "completed"}
                </span>
                {responseTime > 0 ? (
                  <>
                    <span aria-hidden="true" className="hidden h-3.5 w-px bg-zinc-300 sm:block" />
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={13} className="text-zinc-400" aria-hidden="true" />
                      Replies in ~{responseTime}h
                    </span>
                  </>
                ) : null}
                {profile?.location ? (
                  <>
                    <span aria-hidden="true" className="hidden h-3.5 w-px bg-zinc-300 sm:block" />
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-zinc-400" aria-hidden="true" />
                      {profile.location}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {skills.length ? (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {skills.slice(0, 10).map((skill) => (
                <span
                  key={skill}
                  className="max-w-full truncate rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-[12px] font-medium text-zinc-700"
                >
                  {skill}
                </span>
              ))}
              {skills.length > 10 ? (
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-[12px] font-medium text-zinc-500">
                  +{skills.length - 10}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 space-y-5 lg:order-1">
          <Panel title="About">
            <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-zinc-700 md:text-[14px]">
              {about}
            </p>
            {profile?.portfolioUrl || profile?.githubUrl ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                {profile?.portfolioUrl ? (
                  <a
                    href={profile.portfolioUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="rounded-full border border-zinc-200 px-3 py-1.5 text-[11.5px] font-semibold text-zinc-700 transition hover:border-zinc-900"
                  >
                    Portfolio
                  </a>
                ) : null}
                {profile?.githubUrl ? (
                  <a
                    href={profile.githubUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="rounded-full border border-zinc-200 px-3 py-1.5 text-[11.5px] font-semibold text-zinc-700 transition hover:border-zinc-900"
                  >
                    GitHub
                  </a>
                ) : null}
              </div>
            ) : null}
          </Panel>

          {isTalent && (profile?.experience ?? []).length ? (
            <Panel title="Experience">
              <ul className="mt-3 space-y-3">
                {(profile?.experience ?? []).map((item, index) => (
                  <li key={`${item.role}-${index}`} className="text-[13px] leading-snug">
                    <div className="font-bold text-[#111827]">{item.role}</div>
                    <div className="text-zinc-500">
                      {[item.company, item.period].filter(Boolean).join(" · ")}
                    </div>
                    {item.description ? (
                      <p className="mt-1 whitespace-pre-line text-[12.5px] text-zinc-600">{item.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {isInfluencer && influencer ? (
            <Panel title="Social accounts">
              {(influencer.platforms ?? []).length ? (
                <ul className="mt-3 space-y-2">
                  {(influencer.platforms ?? []).map((item, index) => (
                    <li
                      key={`${item.platform}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-bold text-[#111827]">{item.platform || "Platform"}</div>
                        <div className="truncate text-[12px] text-zinc-500">{item.handle}</div>
                      </div>
                      <span className="shrink-0 text-[12px] font-semibold text-zinc-700">
                        {item.followers ? `${item.followers.toLocaleString("en-IN")} followers` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] text-zinc-500">No social accounts added yet.</p>
              )}
              {(influencer.niche ?? []).length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(influencer.niche ?? []).map((tag) => (
                    <span key={tag} className="rounded-full bg-zinc-900 px-3 py-1 text-[11.5px] font-semibold text-white">
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </Panel>
          ) : null}

          {isInfluencer && influencer ? (
            <Panel title="Stats">
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-3">
                  <dt className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-zinc-400">Engagement rate</dt>
                  <dd className="mt-1 text-[18px] font-extrabold text-[#111827]">
                    {influencer.engagementRate ? `${influencer.engagementRate}%` : "Not shared"}
                  </dd>
                </div>
                <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-3">
                  <dt className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-zinc-400">Avg. reel views (last 10)</dt>
                  <dd className="mt-1 text-[18px] font-extrabold text-[#111827]">
                    {influencer.avgReelViews ? influencer.avgReelViews.toLocaleString("en-IN") : "Not shared"}
                  </dd>
                </div>
              </dl>
            </Panel>
          ) : null}

          {isInfluencer && influencer ? (
            <Panel title="Pricing">
              <dl className="mt-3 space-y-2 text-[12.5px]">
                {([
                  ["Post", influencer.pricing?.post],
                  ["Reel", influencer.pricing?.reel],
                  ["Story", influencer.pricing?.story],
                  ["UGC video", influencer.pricing?.ugc],
                  ["Live", influencer.pricing?.live],
                ] as const).map(([label, price]) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="text-zinc-500">{label}</dt>
                    <dd className="font-bold text-[#111827]">{price ? formatMoney(price) : "On request"}</dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-2">
                  <dt className="text-zinc-500">Barter</dt>
                  <dd className="font-bold text-[#111827]">{influencer.barter ? "Yes" : "No"}</dd>
                </div>
                {influencer.barter && influencer.barterPreferences ? (
                  <p className="rounded-xl bg-zinc-50 p-3 text-[12px] text-zinc-600">{influencer.barterPreferences}</p>
                ) : null}
              </dl>
            </Panel>
          ) : null}

          {isInfluencer && influencer?.brandCollaborations ? (
            <Panel title="Work">
              <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-zinc-600">
                {influencer.brandCollaborations}
              </p>
            </Panel>
          ) : null}

          {isTalent ? (
            <Panel title="Preferences">
              <dl className="mt-3 space-y-2.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Notice period</dt>
                  <dd className="font-bold text-[#111827]">
                    {profile?.noticePeriod ? `${profile.noticePeriod} days` : "Not set"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Work mode</dt>
                  <dd className="font-bold text-[#111827]">{profile?.workMode || "Not set"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Preferred cities</dt>
                  <dd className="text-right font-bold text-[#111827]">
                    {(profile?.preferredCities ?? []).join(", ") || "Open"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">Open to relocate</dt>
                  <dd className="font-bold text-[#111827]">{profile?.openToRelocate ? "Yes" : "No"}</dd>
                </div>
                {profile?.currentCompany ? (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-zinc-500">Current</dt>
                    <dd className="text-right font-bold text-[#111827]">
                      {[profile.currentDesignation, profile.currentCompany].filter(Boolean).join(" · ")}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {profile?.startupReady || profile?.laidOff ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profile?.startupReady ? (
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">Startup-ready</span>
                  ) : null}
                  {profile?.laidOff ? (
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">Laid-off talent</span>
                  ) : null}
                </div>
              ) : null}
            </Panel>
          ) : null}

          <Panel title="Portfolio" hint={shots.length ? `${shots.length} piece${shots.length === 1 ? "" : "s"}` : undefined}>
            {shots.length === 0 ? (
              <p className="mt-3 text-[13px] text-zinc-500">No portfolio images yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shots.map((shot, index) => (
                  <div
                    key={`${shot.src}-${index}`}
                    className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={shot.src}
                      alt={shot.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2.5 pb-2 pt-8 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                      <span className="line-clamp-1">{shot.title}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {!isTalent ? (
          <Panel title="Services & packages" hint={gigs.length ? `${gigs.length} active` : undefined}>
            {gigsFeed.error ? <ErrorNote error={gigsFeed.error} className="mt-3" /> : null}
            {gigsFeed.loading && gigs.length === 0 ? (
              <p className="mt-3 text-[13px] text-zinc-500">Loading services…</p>
            ) : null}
            {gigs.length === 0 && !gigsFeed.loading ? (
              <p className="mt-3 text-[13px] text-zinc-500">No active services yet.</p>
            ) : null}
            {gigs.length ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {gigs.map((gig) => {
                  const cover = fileHref(gig.portfolioImages?.[0]);
                  const pkg = gig.packages?.[0];
                  return (
                    <article
                      key={gig.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-zinc-300 hover:shadow-[0_10px_24px_rgba(17,24,39,0.07)]"
                    >
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cover}
                          alt={gig.title}
                          className="aspect-[16/9] w-full bg-zinc-100 object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-[#F1F8EE] to-[#EEF4FF] text-[#7BA86B]">
                          <Briefcase size={26} aria-hidden="true" />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col p-4">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                          {gig.category}
                        </span>
                        <h3 className="mt-1 line-clamp-2 text-[14.5px] font-extrabold leading-snug text-[#111827]">
                          {gig.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-zinc-500">
                          {gig.description}
                        </p>
                        <div className="mt-auto flex items-end justify-between gap-2 pt-3.5">
                          {pkg ? (
                            <div className="min-w-0">
                              <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                                Starting at
                              </div>
                              <div className="text-[15px] font-extrabold leading-tight text-[#111827]">
                                {formatMoney(pkg.fixedPrice)}
                                <span className="ml-1 text-[11px] font-medium text-zinc-500">
                                  · {pkg.deliveryDays}d
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[12px] text-zinc-500">Custom scope</span>
                          )}
                          <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[10.5px] font-semibold text-zinc-600">
                            {gig.orders ?? 0} orders
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}
          </Panel>
          ) : null}

          {categories.length || subCategories.length || skills.length ? (
            <Panel title="Expertise">
              <div className="mt-4 space-y-4">
                {categories.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">Categories</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {categories.map((category) => (
                        <span
                          key={category}
                          className="rounded-full bg-zinc-900 px-3 py-1 text-[11.5px] font-semibold text-white"
                        >
                          {category}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {subCategories.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">
                      Specialises in
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {subCategories.map((item) => (
                        <span
                          key={item}
                          className="rounded-full border border-zinc-200 px-3 py-1 text-[11.5px] font-medium text-zinc-700"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {skills.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">Skills</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {skills.map((skill) => (
                        <span
                          key={skill}
                          className={
                            aiSkills.includes(skill)
                              ? "rounded-full bg-[#FDE9EA] px-3 py-1 text-[11.5px] font-semibold text-[#B91C1C] ring-1 ring-[#E11D25]/30"
                              : "rounded-full bg-zinc-100 px-3 py-1 text-[11.5px] font-medium text-zinc-800"
                          }
                        >
                          {skill}
                        </span>
                      ))}
                      {aiSkills
                        .filter((skill) => !skills.includes(skill))
                        .map((skill) => (
                          <span
                            key={`ai-${skill}`}
                            className="rounded-full bg-[#FDE9EA] px-3 py-1 text-[11.5px] font-semibold text-[#B91C1C] ring-1 ring-[#E11D25]/30"
                          >
                            {skill}
                          </span>
                        ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}

          {(profile?.education ?? []).length ||
          (profile?.certifications ?? []).length ||
          languages.length ? (
            <Panel title="Background">
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                {(profile?.education ?? []).length ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">
                      <GraduationCap size={13} aria-hidden="true" />
                      Education
                    </div>
                    <ul className="mt-2.5 space-y-2.5">
                      {(profile?.education ?? []).map((ed, index) => (
                        <li key={`${ed.degree}-${index}`} className="text-[12.5px] leading-snug">
                          <div className="font-bold text-[#111827]">{ed.degree || "Degree"}</div>
                          <div className="text-zinc-500">
                            {ed.institution || "Institution"}
                            {ed.year ? ` · ${ed.year}` : ""}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {(profile?.certifications ?? []).length ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">
                      <Award size={13} aria-hidden="true" />
                      Certifications
                    </div>
                    <ul className="mt-2.5 space-y-2.5">
                      {(profile?.certifications ?? []).map((cert, index) => (
                        <li key={`${cert.name}-${index}`} className="text-[12.5px] leading-snug">
                          <div className="font-bold text-[#111827]">{cert.name || "Certificate"}</div>
                          <div className="text-zinc-500">
                            {cert.issuer || "Issuer"}
                            {cert.year ? ` · ${cert.year}` : ""}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {languages.length ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-zinc-400">
                      <Languages size={13} aria-hidden="true" />
                      Languages
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {languages.map((language) => (
                        <span
                          key={language}
                          className="rounded-full border border-zinc-200 px-2.5 py-1 text-[11.5px] text-zinc-700"
                        >
                          {language}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}
        </div>

        <aside className="order-1 space-y-4 self-start lg:order-2 lg:sticky lg:top-6">
          <ShareProfileLink id={providerId} categories={profile?.categories} />

          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_18px_40px_rgba(17,24,39,0.08)]">
            <div className="p-5">
              {isTalent ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                    Recruitment profile
                  </div>
                  <div className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827]">
                    {profile?.employmentPreference || "Open to opportunities"}
                  </div>
                  <p className="mt-2 text-[12px] text-zinc-500">
                    {profile?.availabilityStatus || "Availability not specified"} ·{" "}
                    {profile?.yearsOfExperience ?? 0} years of experience
                  </p>
                  {profile?.expectedSalary ? (
                    <p className="mt-1 text-[12px] text-zinc-500">
                      Expected {formatMoney(profile.expectedSalary)}/month
                    </p>
                  ) : null}
                </>
              ) : hourlyEnabled ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                    Hourly rate
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-[30px] font-extrabold leading-none tracking-[-0.02em] text-[#111827]">
                      {formatMoney(hourlyRate)}
                    </span>
                    <span className="text-[13px] font-semibold text-zinc-500">/hour</span>
                  </div>
                  {projectEnabled ? (
                    <p className="mt-2 text-[12px] text-zinc-500">
                      Project pricing: Starting at {formatMoney(profile?.startingPrice ?? 0)}
                    </p>
                  ) : null}
                </>
              ) : projectEnabled ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                    Project pricing
                  </div>
                  <div className="mt-1 text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827]">
                    From {formatMoney(profile?.startingPrice ?? 0)}
                  </div>
                  <p className="mt-2 text-[12px] text-zinc-500">
                    Fixed-price packages with an agreed scope and delivery date.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-zinc-400">Pricing</div>
                  <div className="mt-1 text-[18px] font-extrabold text-[#111827]">Contact for a quote</div>
                </>
              )}

              {canHire ? (
                <>
                  {chatError ? <ErrorNote error={chatError} className="mt-3" /> : null}
                  {resumeError ? <ErrorNote error={resumeError} className="mt-3" /> : null}
                  <div className="mt-4 space-y-2">
                    {isTalent ? (
                      <button
                        type="button"
                        disabled={!profile?.resumeAvailable}
                        onClick={() => void openResume()}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-5 py-3 text-[13.5px] font-bold text-zinc-800 transition hover:border-zinc-900 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <FileText size={15} aria-hidden="true" />
                        {profile?.resumeAvailable ? "View Resume" : "Resume unavailable"}
                      </button>
                    ) : null}
                    {!isTalent && hourlyEnabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!session) {
                            rememberChatTarget({ providerId });
                            spa.goAuth("login");
                            return;
                          }
                          setHireOpen(true);
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white shadow-[0_4px_14px_rgba(0,0,0,0.2)] transition-colors hover:bg-[#333333]"
                      >
                        Hire hourly
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={startingChat || !isObjectId(providerId)}
                      onClick={() => void startChatForProvider()}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-bold transition-colors disabled:opacity-60 ${
                        hourlyEnabled
                          ? "border border-zinc-900 bg-white text-zinc-900 hover:bg-zinc-50"
                          : "bg-[#111111] text-white hover:bg-[#333333]"
                      }`}
                    >
                      <MessageSquare size={15} strokeWidth={2.5} aria-hidden="true" />
                      {startingChat ? "Opening…" : isTalent ? "Contact Candidate" : `Message ${firstName}`}
                    </button>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">
                    {isTalent
                      ? "Contact this candidate to discuss the role, availability and next steps."
                      : "Your first message is free. Hourly work is only billed for hours you approve."}
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[11.5px] leading-relaxed text-zinc-400">
                  This is how customers see your pricing and profile.
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-zinc-100 bg-zinc-50/70 px-5 py-3.5">
              <div className="flex items-center gap-2 text-[12px] text-zinc-500">
                <ShieldCheck size={14} className="text-[#14A800]" aria-hidden="true" />
                Escrow-protected payments
              </div>
              {!isTalent ? (
                <div className="flex items-center gap-2 text-[12px] text-zinc-500">
                  <Clock size={14} className="text-[#14A800]" aria-hidden="true" />
                  Hourly rate locked when the request is sent
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[12px] text-zinc-500">
                  <FileText size={14} className="text-[#14A800]" aria-hidden="true" />
                  Resume shared only with signed-in customers
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5">
            <h2 className="text-[13px] font-extrabold text-[#111827]">At a glance</h2>
            <dl className="mt-3 space-y-2.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-400">Completed projects</dt>
                <dd className="font-bold text-[#111827]">{completedProjects}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-400">Response time</dt>
                <dd className="font-bold text-[#111827]">
                  {responseTime > 0 ? `~${responseTime}h` : "Not set"}
                </dd>
              </div>
              {isTalent ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-zinc-400">Experience</dt>
                    <dd className="font-bold text-[#111827]">{profile?.yearsOfExperience ?? 0} years</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-zinc-400">Employment</dt>
                    <dd className="font-bold text-[#111827]">{profile?.employmentPreference || "Not set"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-zinc-400">Availability</dt>
                    <dd className="font-bold text-[#111827]">{profile?.availabilityStatus || "Not set"}</dd>
                  </div>
                </>
              ) : profile?.experienceLevel ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-400">Experience</dt>
                  <dd className="font-bold capitalize text-[#111827]">{profile.experienceLevel}</dd>
                </div>
              ) : null}
              {memberSince ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-400">On ShareWork since</dt>
                  <dd className="font-bold text-[#111827]">{memberSince}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-zinc-400">Status</dt>
                <dd className={`font-bold ${online ? "text-[#0F7A00]" : "text-zinc-500"}`}>
                  {online ? "Online now" : "Offline"}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {hireOpen ? (
        <HireProviderModal
          provider={{
            id: providerId,
            name: user?.name ?? "Provider",
            startingPrice: profile?.startingPrice,
            hourlyPricing: profile?.hourlyPricing,
            projectPricingEnabled: profile?.projectPricingEnabled,
          }}
          onClose={() => setHireOpen(false)}
          onProjectHire={async () => {
            setHireOpen(false);
            await startChatForProvider();
          }}
        />
      ) : null}
    </div>
  );
}
