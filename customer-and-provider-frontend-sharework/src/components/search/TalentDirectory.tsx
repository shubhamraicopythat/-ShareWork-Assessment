"use client";

import {
  Briefcase,
  FileText,
  MapPin,
  MessageSquare,
  UserRound,
} from "lucide-react";
import { VerifiedBadge } from "@/components/app/VerifiedBadge";
import {
  initials,
  presetAvatar,
  publicProviderName,
  type DiscoveryProvider,
} from "@/lib/express";

function availabilityTone(status?: string) {
  if (status === "Available Immediately") return "bg-[#EAF7E4] text-[#0F7A00]";
  if (status === "Notice Period") return "bg-[#FFF4E5] text-[#9A5B00]";
  return "bg-[#F1F2F4] text-[#62646A]";
}

export default function TalentDirectory({
  providers,
  canContact,
  onViewProfile,
  onContact,
  onResume,
}: {
  providers: DiscoveryProvider[];
  canContact: boolean;
  onViewProfile: (provider: DiscoveryProvider) => void;
  onContact: (provider: DiscoveryProvider) => void;
  onResume: (provider: DiscoveryProvider) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {providers.map((provider) => {
        const name = publicProviderName(provider.name);
        const skills = (provider.skills ?? []).filter((skill) => skill.trim());
        const visibleSkills = skills.slice(0, 4);
        const hiddenSkills = skills.length - visibleSkills.length;
        const years = Number(provider.yearsOfExperience);
        const hasYears = Number.isFinite(years) && years >= 0;

        return (
          <article
            key={provider.id}
            className="flex h-full flex-col rounded-2xl border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-[#D6D7DB] hover:shadow-[0_12px_28px_rgba(0,0,0,0.08)]"
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-900 text-[16px] font-bold text-white"
                style={{ background: presetAvatar(provider.avatar) ? "transparent" : undefined }}
              >
                {presetAvatar(provider.avatar) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={presetAvatar(provider.avatar) as string} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(name)
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate text-[16px] font-extrabold leading-tight text-[#111827]">
                    {name}
                  </h3>
                  {provider.isVerified ? <VerifiedBadge className="h-[15px] w-[15px]" /> : null}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12.5px] font-semibold leading-snug text-[#3F4145]">
                  {provider.title || "Tech professional"}
                </p>
                {provider.availabilityStatus ? (
                  <span
                    className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${availabilityTone(
                      provider.availabilityStatus,
                    )}`}
                  >
                    {provider.availabilityStatus}
                  </span>
                ) : null}
              </div>
            </div>

            {provider.bio ? (
              <p className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-[#62646A]">
                {provider.bio}
              </p>
            ) : null}

            {visibleSkills.length ? (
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
                  <span className="rounded-full bg-[#F1F1F4] px-2.5 py-1 text-[11px] font-medium text-[#62646A]">
                    +{hiddenSkills}
                  </span>
                ) : null}
              </div>
            ) : null}

            <dl className="mt-3 grid grid-cols-1 gap-1.5 text-[12px] text-[#62646A]">
              <div className="flex items-center gap-1.5">
                <Briefcase size={13} className="text-[#95979D]" aria-hidden="true" />
                <span>{hasYears ? `${years} year${years === 1 ? "" : "s"} experience` : "Experience not listed"}</span>
              </div>
              {provider.location ? (
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="text-[#95979D]" aria-hidden="true" />
                  <span className="truncate">{provider.location}</span>
                </div>
              ) : null}
              {provider.employmentPreference ? (
                <div className="flex items-center gap-1.5">
                  <UserRound size={13} className="text-[#95979D]" aria-hidden="true" />
                  <span>Open to {provider.employmentPreference}</span>
                </div>
              ) : null}
            </dl>

            <div className="mt-auto pt-3">
              <div className="flex items-center gap-1.5 border-t border-[#EDEDF0] pt-3 text-[11.5px]">
                <FileText
                  size={13}
                  className={provider.resumeAvailable ? "text-[#14A800]" : "text-[#A1A3A9]"}
                  aria-hidden="true"
                />
                <span className={provider.resumeAvailable ? "font-semibold text-[#0F7A00]" : "text-[#95979D]"}>
                  {provider.resumeAvailable ? "Resume available" : "Resume not uploaded"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewProfile(provider)}
                  className="inline-flex flex-1 items-center justify-center rounded-full border border-[#222325] bg-white px-3 py-2 text-[12px] font-bold text-[#222325] transition hover:bg-[#222325] hover:text-white"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  disabled={!provider.resumeAvailable}
                  onClick={() => onResume(provider)}
                  className="inline-flex flex-1 items-center justify-center rounded-full border border-[#E4E5E7] bg-white px-3 py-2 text-[12px] font-bold text-[#3F4145] transition hover:border-[#222325] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  View Resume
                </button>
                {canContact ? (
                  <button
                    type="button"
                    onClick={() => onContact(provider)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#111111] px-3 py-2 text-[12px] font-bold text-white transition hover:bg-[#333333]"
                  >
                    <MessageSquare size={13} aria-hidden="true" />
                    Contact Candidate
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
