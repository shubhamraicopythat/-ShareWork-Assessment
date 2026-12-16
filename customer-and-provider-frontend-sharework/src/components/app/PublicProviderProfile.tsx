"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Award,
  Briefcase,
  Check,
  Clock,
  FileText,
  FolderOpen,
  GraduationCap,
  Languages,
  Link2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
} from "lucide-react";
import { ErrorNote, Spinner } from "@/components/app/ui";
import { VerifiedBadge } from "@/components/app/VerifiedBadge";
import {
  hasHourlyRate,
  initials,
  presetAvatar,
  providerHeadline,
  publicProviderName,
  TALENT_CATEGORY,
  type DiscoveryProvider,
} from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { fetchProviderPreview } from "@/lib/search";
import { useAsync } from "@/lib/use-async";
import { providerShareUrl } from "@/lib/provider-link";
import { SHARE_LINK_CATEGORY } from "@/components/app/ShareProfileLink";
import { InfluencerDetails, TalentPreferences } from "@/components/app/ProfileNichePanels";
import { fileHref } from "@/lib/files";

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
    <section className="rounded-2xl border border-[#E9E9EC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-extrabold tracking-[-0.01em] text-[#111827]">{title}</h2>
        {hint ? <span className="text-[11.5px] font-medium text-[#95979D]">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

function TrustRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-[12px] text-[#62646A]">
      <span className="text-[#14A800]">{icon}</span>
      <span>{children}</span>
    </div>
  );
}

/**
 * The profile a visitor sees before signing in: a shared link (`/providers/<id>`)
 * or "View profile" from the public search list lands here.
 */
export default function PublicProviderProfile({
  id,
  onBack,
  onChat,
  onHire,
  onResume,
}: {
  id: string;
  onBack: () => void;
  onChat: (provider: DiscoveryProvider) => void;
  onHire?: (provider: DiscoveryProvider) => void;
  onResume?: (provider: DiscoveryProvider) => void;
}) {
  const { formatMoney } = useLocale();
  const remote = useAsync(() => fetchProviderPreview(id), [id]);
  const provider = remote.data;
  const [copied, setCopied] = useState(false);
  // Only Influencer Marketing profiles expose a shareable public link.
  const canShare = Boolean(
    (provider?.categories ?? []).includes(SHARE_LINK_CATEGORY),
  );

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(providerShareUrl(id));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be blocked; the share action simply stays silent.
    }
  };

  if (remote.loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[13px] text-[#95979D]">
        <Spinner className="h-4 w-4" />
        Loading profile…
      </div>
    );
  }

  if (remote.error) {
    return (
      <div className="pt-8">
        <ErrorNote error={remote.error} />
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#222325] hover:underline"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to all experts
        </button>
      </div>
    );
  }

  if (!provider) {
    return (
      <div className="pt-10 text-center">
        <p className="text-[15px] font-bold text-[#222325]">This profile is not available.</p>
        <p className="mt-1 text-[13px] text-[#62646A]">
          The provider may have hidden their profile or is no longer listed.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#222325] px-5 py-2 text-[13px] font-bold text-[#222325] transition hover:bg-[#222325] hover:text-white"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to all experts
        </button>
      </div>
    );
  }

  const name = publicProviderName(provider.name);
  const firstName = name.split(" ")[0] || "provider";
  const headline = providerHeadline(provider.title);
  const location = provider.location?.trim();
  const rating = Number(provider.rating) || 0;
  const reviews = Number(provider.reviewsCount) || 0;
  const completedProjects = Number(provider.completedProjects ?? provider.portfolioProjects) || 0;
  const responseTime = Number(provider.responseTime) || 0;
  const bio = provider.bio?.trim();
  const skills = (provider.skills ?? []).filter((skill) => skill.trim());
  const categories = (provider.categories ?? []).filter(Boolean);
  const subCategories = (provider.subCategories ?? []).filter(Boolean);
  const languages = (provider.languages ?? []).filter(Boolean);
  const services = provider.gigs ?? [];
  const hourlyEnabled = hasHourlyRate(provider.hourlyPricing);
  const projectEnabled = provider.projectPricingEnabled !== false;
  const hourlyRate = Number(provider.hourlyPricing?.rate) || 0;
  const online = provider.onlineStatus === "online";
  const isTalent = (provider.categories ?? []).includes(TALENT_CATEGORY);
  const isInfluencer = (provider.categories ?? []).includes("Influencers Marketing");
  const memberSince = provider.memberSince
    ? new Date(provider.memberSince).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      })
    : "";

  const imageSrc = (value?: string | null) => {
    if (!value) return "";
    if (value.startsWith("http://") || value.startsWith("https://")) return value;
    return fileHref(value) ?? "";
  };

  const shots: Array<{ src: string; title: string; link?: string }> = [];
  for (const item of provider.portfolio ?? []) {
    for (const image of item.images ?? []) {
      const src = imageSrc(image);
      if (src) shots.push({ src, title: item.title || "Portfolio project", link: item.link });
    }
  }
  for (const gig of services) {
    for (const file of gig.portfolioImages ?? []) {
      const src = fileHref(file);
      if (src) shots.push({ src, title: gig.title });
    }
  }
  const visibleShots = shots.slice(0, 9);

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-5 md:px-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#62646A] transition hover:text-[#222325]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to all experts
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E5E7] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#3F4145] transition hover:border-[#C9CBD0] hover:bg-[#F7F8FA]"
          >
            {copied ? (
              <Check size={14} className="text-[#14A800]" aria-hidden="true" />
            ) : (
              <Link2 size={14} aria-hidden="true" />
            )}
            {copied ? "Link copied" : "Share profile"}
          </button>
        ) : null}
      </div>

      <header className="relative mt-4 overflow-hidden rounded-[24px] border border-[#E6E8E4] bg-white">
        <div className="h-24 bg-gradient-to-r from-[#EAF7E4] via-[#F5FAF1] to-[#EDF4FF] md:h-28" />
        <div className="px-5 pb-6 md:px-8 md:pb-7">
          <div className="-mt-12 flex flex-col gap-4 md:-mt-14 md:flex-row md:items-end md:gap-6">
            <div className="relative shrink-0 self-start">
              <div
                className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-zinc-900 text-[26px] font-bold text-white shadow-[0_6px_20px_rgba(17,24,39,0.16)] md:h-[116px] md:w-[116px] md:text-[32px]"
                style={{ background: presetAvatar(provider.avatar) ? "transparent" : undefined }}
              >
                {presetAvatar(provider.avatar) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={presetAvatar(provider.avatar) as string} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(name)
                )}
              </div>
              {online ? (
                <span
                  title="Online now"
                  className="absolute bottom-1.5 right-1.5 h-4 w-4 rounded-full border-[3px] border-white bg-[#14A800]"
                />
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827] md:text-[32px]">
                  {name}
                </h1>
                {provider.isVerified ? <VerifiedBadge className="h-5 w-5 md:h-6 md:w-6" /> : null}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    online ? "bg-[#EAF7E4] text-[#0F7A00]" : "bg-[#F1F2F4] text-[#62646A]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${online ? "bg-[#14A800]" : "bg-[#A1A3A9]"}`}
                  />
                  {online ? "Available now" : "Offline"}
                </span>
              </div>

              {headline ? (
                <p className="mt-1.5 max-w-[62ch] text-[15px] leading-snug text-[#1F2937] md:text-[16.5px]">
                  {headline}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-[#62646A] md:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <Star size={14} className="text-[#F5A623]" fill="#F5A623" aria-hidden="true" />
                  <span className="font-bold text-[#111827]">{rating.toFixed(1)}</span>
                  <span>
                    ({reviews > 0 ? `${reviews} review${reviews === 1 ? "" : "s"}` : "No reviews yet"})
                  </span>
                </span>
                <span aria-hidden="true" className="hidden h-3.5 w-px bg-[#D9DBDF] sm:block" />
                {isTalent && provider.yearsOfExperience !== null && provider.yearsOfExperience !== undefined ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase size={13} className="text-[#95979D]" aria-hidden="true" />
                    <span className="font-semibold text-[#111827]">{provider.yearsOfExperience}</span> years
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase size={13} className="text-[#95979D]" aria-hidden="true" />
                    <span className="font-semibold text-[#111827]">{completedProjects}</span> completed
                  </span>
                )}
                {isTalent && provider.availabilityStatus ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF7E4] px-2 py-0.5 text-[11px] font-bold text-[#0F7A00]">
                    {provider.availabilityStatus}
                  </span>
                ) : null}
                {responseTime > 0 ? (
                  <>
                    <span aria-hidden="true" className="hidden h-3.5 w-px bg-[#D9DBDF] sm:block" />
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={13} className="text-[#95979D]" aria-hidden="true" />
                      Replies in ~{responseTime}h
                    </span>
                  </>
                ) : null}
                {location ? (
                  <>
                    <span aria-hidden="true" className="hidden h-3.5 w-px bg-[#D9DBDF] sm:block" />
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#95979D]" aria-hidden="true" />
                      {location}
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
                  className="max-w-full truncate rounded-full border border-[#E4E5E7] bg-[#FAFAFB] px-3 py-1 text-[12px] font-medium text-[#3F4145]"
                >
                  {skill}
                </span>
              ))}
              {skills.length > 10 ? (
                <span className="rounded-full bg-[#F1F1F4] px-3 py-1 text-[12px] font-medium text-[#62646A]">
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
            <p className="mt-3 whitespace-pre-line text-[13.5px] leading-relaxed text-[#3F4145] md:text-[14px]">
              {bio || "This provider has not written a bio yet."}
            </p>
          </Panel>

          {isTalent ? (
            <Panel title="Hiring details">
              <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#95979D]">Experience</dt>
                  <dd className="mt-0.5 font-semibold text-[#111827]">
                    {provider.yearsOfExperience ?? 0} years
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#95979D]">Employment</dt>
                  <dd className="mt-0.5 font-semibold text-[#111827]">
                    {provider.employmentPreference || "Open to opportunities"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#95979D]">Availability</dt>
                  <dd className="mt-0.5 font-semibold text-[#111827]">
                    {provider.availabilityStatus || "Not specified"}
                  </dd>
                </div>
                {provider.expectedSalary ? (
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#95979D]">Expected salary</dt>
                    <dd className="mt-0.5 font-semibold text-[#111827]">
                      {formatMoney(provider.expectedSalary)}/month
                    </dd>
                  </div>
                ) : null}
              </dl>
              {(provider.portfolioUrl || provider.githubUrl) ? (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EDEDF0] pt-3">
                  {provider.portfolioUrl ? (
                    <a href={provider.portfolioUrl} target="_blank" rel="noreferrer noopener" className="rounded-full border border-[#E4E5E7] px-3 py-1.5 text-[11.5px] font-semibold text-[#3F4145] hover:border-[#222325]">Portfolio</a>
                  ) : null}
                  {provider.githubUrl ? (
                    <a href={provider.githubUrl} target="_blank" rel="noreferrer noopener" className="rounded-full border border-[#E4E5E7] px-3 py-1.5 text-[11.5px] font-semibold text-[#3F4145] hover:border-[#222325]">GitHub</a>
                  ) : null}
                </div>
              ) : null}
            </Panel>
          ) : null}

          {isTalent && (provider.experience ?? []).length ? (
            <Panel title="Experience">
              <ul className="mt-3 space-y-3">
                {(provider.experience ?? []).map((item, index) => (
                  <li key={`${item.role}-${index}`} className="text-[13px] leading-snug">
                    <div className="font-bold text-[#111827]">{item.role}</div>
                    <div className="text-[#62646A]">
                      {[item.company, item.period].filter(Boolean).join(" · ")}
                    </div>
                    {item.description ? (
                      <p className="mt-1 whitespace-pre-line text-[12.5px] text-[#62646A]">{item.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {isInfluencer ? <InfluencerDetails influencer={provider.influencer} /> : null}
          {isTalent ? <TalentPreferences profile={provider} /> : null}

          {!isTalent && services.length ? (
            <Panel title="Services & packages" hint={`${services.length} active`}>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {services.map((gig) => {
                  const cover = fileHref(gig.portfolioImages?.[0]);
                  return (
                    <article
                      key={gig.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-[#E9E9EC] bg-white transition hover:border-[#D6D7DB] hover:shadow-[0_10px_24px_rgba(17,24,39,0.07)]"
                    >
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cover}
                          alt={gig.title}
                          className="aspect-[16/9] w-full bg-[#F1F2F4] object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-[#F1F8EE] to-[#EEF4FF] text-[#7BA86B]">
                          <Briefcase size={26} aria-hidden="true" />
                        </div>
                      )}
                      <div className="px-3.5 py-3">
                        <h3 className="line-clamp-2 text-[13.5px] font-extrabold leading-snug text-[#111827]">
                          {gig.title}
                        </h3>
                      </div>
                    </article>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          {visibleShots.length ? (
            <Panel title="Selected work" hint={`${shots.length} piece${shots.length === 1 ? "" : "s"}`}>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {visibleShots.map((shot, index) => {
                  const media = (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={shot.src}
                        alt={shot.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2.5 pb-2 pt-8 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                        <span className="line-clamp-1">{shot.title}</span>
                      </div>
                    </>
                  );
                  return shot.link ? (
                    <a
                      key={`${shot.src}-${index}`}
                      href={shot.link}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E9E9EC] bg-[#F1F2F4]"
                    >
                      {media}
                    </a>
                  ) : (
                    <div
                      key={`${shot.src}-${index}`}
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E9E9EC] bg-[#F1F2F4]"
                    >
                      {media}
                    </div>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          {categories.length || subCategories.length || skills.length ? (
            <Panel title="Expertise">
              <div className="mt-4 space-y-4">
                {categories.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      Categories
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {categories.map((category) => (
                        <span
                          key={category}
                          className="rounded-full bg-[#111827] px-3 py-1 text-[11.5px] font-semibold text-white"
                        >
                          {category}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {subCategories.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      Specialises in
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {subCategories.map((item) => (
                        <span
                          key={item}
                          className="rounded-full border border-[#E4E5E7] px-3 py-1 text-[11.5px] font-medium text-[#3F4145]"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {skills.length ? (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      Skills
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full bg-[#F1F1F4] px-3 py-1 text-[11.5px] font-medium text-[#222325]"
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

          {(provider.education ?? []).length ||
          (provider.certifications ?? []).length ||
          languages.length ? (
            <Panel title="Background">
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                {(provider.education ?? []).length ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      <GraduationCap size={13} aria-hidden="true" />
                      Education
                    </div>
                    <ul className="mt-2.5 space-y-2.5">
                      {(provider.education ?? []).map((ed, index) => (
                        <li key={`${ed.degree}-${index}`} className="text-[12.5px] leading-snug">
                          <div className="font-bold text-[#111827]">{ed.degree || "Degree"}</div>
                          <div className="text-[#62646A]">
                            {ed.institution || "Institution"}
                            {ed.year ? ` · ${ed.year}` : ""}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {(provider.certifications ?? []).length ? (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      <Award size={13} aria-hidden="true" />
                      Certifications
                    </div>
                    <ul className="mt-2.5 space-y-2.5">
                      {(provider.certifications ?? []).map((cert, index) => (
                        <li key={`${cert.name}-${index}`} className="text-[12.5px] leading-snug">
                          <div className="font-bold text-[#111827]">{cert.name || "Certificate"}</div>
                          <div className="text-[#62646A]">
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
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
                      <Languages size={13} aria-hidden="true" />
                      Languages
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {languages.map((language) => (
                        <span
                          key={language}
                          className="rounded-full border border-[#E4E5E7] px-2.5 py-1 text-[11.5px] text-[#3F4145]"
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

        <aside className="order-1 space-y-4 self-start lg:order-2 lg:sticky lg:top-24">
          <div className="overflow-hidden rounded-2xl border border-[#E4E5E7] bg-white shadow-[0_18px_40px_rgba(17,24,39,0.08)]">
            <div className="p-5">
              {isTalent ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7A7D85]">
                    Recruitment profile
                  </div>
                  <div className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827]">
                    {provider.employmentPreference || "Open to opportunities"}
                  </div>
                  <p className="mt-2 text-[12px] text-[#62646A]">
                    {provider.availabilityStatus || "Availability not specified"} ·{" "}
                    {provider.yearsOfExperience ?? 0} years of experience
                  </p>
                </>
              ) : hourlyEnabled ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7A7D85]">
                    Hourly rate
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-[32px] font-extrabold leading-none tracking-[-0.02em] text-[#111827]">
                      {formatMoney(hourlyRate)}
                    </span>
                    <span className="text-[13px] font-semibold text-[#62646A]">/hour</span>
                  </div>
                  {projectEnabled ? (
                    <p className="mt-2 text-[12px] text-[#62646A]">
                      Project pricing: Starting at {formatMoney(provider.startingPrice ?? 0)}
                    </p>
                  ) : null}
                </>
              ) : projectEnabled ? (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7A7D85]">
                    Project pricing
                  </div>
                  <div className="mt-1 text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-[#111827]">
                    From {formatMoney(provider.startingPrice ?? 0)}
                  </div>
                  <p className="mt-2 text-[12px] text-[#62646A]">
                    Fixed-price packages with an agreed scope and delivery date.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7A7D85]">
                    Pricing
                  </div>
                  <div className="mt-1 text-[20px] font-extrabold text-[#111827]">Contact for a quote</div>
                </>
              )}

              <div className="mt-4 space-y-2">
                {isTalent && onResume ? (
                  <button
                    type="button"
                    onClick={() => onResume(provider)}
                    disabled={!provider.resumeAvailable}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#E4E5E7] bg-white px-5 py-3 text-[13.5px] font-bold text-[#222325] transition-colors hover:border-[#222325] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FileText size={15} aria-hidden="true" />
                    {provider.resumeAvailable ? "View Resume" : "Resume unavailable"}
                  </button>
                ) : null}
                {!isTalent && hourlyEnabled && onHire ? (
                  <button
                    type="button"
                    onClick={() => onHire(provider)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white shadow-[0_4px_14px_rgba(0,0,0,0.2)] transition-colors hover:bg-[#333333]"
                  >
                    Hire hourly
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onChat(provider)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-bold transition-colors ${
                    hourlyEnabled
                      ? "border border-[#222325] bg-white text-[#222325] hover:bg-[#F5F5F5]"
                      : "bg-[#111111] text-white hover:bg-[#333333]"
                  }`}
                >
                  <MessageSquare size={15} strokeWidth={2.5} aria-hidden="true" />
                  {isTalent ? "Contact Candidate" : `Message ${firstName}`}
                </button>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-[#7A7D85]">
                {isTalent
                  ? "Sign in as a customer to view the resume and contact this candidate."
                  : "Sign in to start this chat. Your first message is free, and hourly work is only billed for hours you approve."}
              </p>
            </div>

            <div className="space-y-2 border-t border-[#EDEDF0] bg-[#FAFAFB] px-5 py-3.5">
              <TrustRow icon={<ShieldCheck size={14} aria-hidden="true" />}>
                {isTalent ? "Verified candidate profile" : "Escrow-protected payments"}
              </TrustRow>
              {!isTalent ? (
                <TrustRow icon={<Clock size={14} aria-hidden="true" />}>
                  Hourly rate locked when you send a request
                </TrustRow>
              ) : null}
              {provider.isVerified ? (
                <TrustRow icon={<Check size={14} aria-hidden="true" />}>Identity verified</TrustRow>
              ) : null}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E9E9EC] bg-white p-5">
            <h2 className="text-[13px] font-extrabold text-[#111827]">At a glance</h2>
            <dl className="mt-3 space-y-2.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#7A7D85]">Completed projects</dt>
                <dd className="font-bold text-[#111827]">{completedProjects}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#7A7D85]">Response time</dt>
                <dd className="font-bold text-[#111827]">
                  {responseTime > 0 ? `~${responseTime}h` : "Not set"}
                </dd>
              </div>
              {isTalent ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#7A7D85]">Experience</dt>
                  <dd className="font-bold text-[#111827]">{provider.yearsOfExperience ?? 0} years</dd>
                </div>
              ) : provider.experienceLevel ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#7A7D85]">Experience</dt>
                  <dd className="font-bold capitalize text-[#111827]">{provider.experienceLevel}</dd>
                </div>
              ) : null}
              {memberSince ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#7A7D85]">On ShareWork since</dt>
                  <dd className="font-bold text-[#111827]">{memberSince}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[#7A7D85]">Status</dt>
                <dd className={`font-bold ${online ? "text-[#0F7A00]" : "text-[#62646A]"}`}>
                  {online ? "Online now" : "Offline"}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex items-center gap-1.5 border-t border-[#F0F0F2] pt-3 text-[11.5px] text-[#7A7D85]">
              <FolderOpen size={13} aria-hidden="true" />
              {completedProjects} project{completedProjects === 1 ? "" : "s"} delivered
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
