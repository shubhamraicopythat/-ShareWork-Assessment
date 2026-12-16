"use client";

import type { ExpressInfluencerProfile, ExpressProviderProfile } from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#E9E9EC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:p-6">
      <h2 className="text-[15px] font-extrabold tracking-[-0.01em] text-[#111827]">{title}</h2>
      {children}
    </section>
  );
}

/** Social accounts, stats, deliverable pricing and past brand work for influencers. */
export function InfluencerDetails({
  influencer,
}: {
  influencer?: ExpressInfluencerProfile;
}) {
  const { formatMoney } = useLocale();
  if (!influencer) return null;

  return (
    <>
      <Shell title="Social accounts">
        {(influencer.platforms ?? []).length ? (
          <ul className="mt-3 space-y-2">
            {(influencer.platforms ?? []).map((item, index) => (
              <li
                key={`${item.platform}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-[#111827]">{item.platform || "Platform"}</div>
                  <div className="truncate text-[12px] text-[#62646A]">{item.handle}</div>
                </div>
                <span className="shrink-0 text-[12px] font-semibold text-[#3F4145]">
                  {item.followers ? `${item.followers.toLocaleString("en-IN")} followers` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[13px] text-[#62646A]">No social accounts added yet.</p>
        )}
        {(influencer.niche ?? []).length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(influencer.niche ?? []).map((tag) => (
              <span key={tag} className="rounded-full bg-[#111111] px-3 py-1 text-[11.5px] font-semibold text-white">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </Shell>

      <Shell title="Stats">
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] p-3">
            <dt className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#95979D]">Engagement rate</dt>
            <dd className="mt-1 text-[18px] font-extrabold text-[#111827]">
              {influencer.engagementRate ? `${influencer.engagementRate}%` : "Not shared"}
            </dd>
          </div>
          <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] p-3">
            <dt className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#95979D]">
              Avg. reel views (last 10)
            </dt>
            <dd className="mt-1 text-[18px] font-extrabold text-[#111827]">
              {influencer.avgReelViews ? influencer.avgReelViews.toLocaleString("en-IN") : "Not shared"}
            </dd>
          </div>
        </dl>
      </Shell>

      <Shell title="Pricing">
        <dl className="mt-3 space-y-2 text-[12.5px]">
          {([
            ["Post", influencer.pricing?.post],
            ["Reel", influencer.pricing?.reel],
            ["Story", influencer.pricing?.story],
            ["UGC video", influencer.pricing?.ugc],
            ["Live", influencer.pricing?.live],
          ] as const).map(([label, price]) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="text-[#7A7D85]">{label}</dt>
              <dd className="font-bold text-[#111827]">{price ? formatMoney(price) : "On request"}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-[#EFEFF2] pt-2">
            <dt className="text-[#7A7D85]">Barter</dt>
            <dd className="font-bold text-[#111827]">{influencer.barter ? "Yes" : "No"}</dd>
          </div>
          {influencer.barter && influencer.barterPreferences ? (
            <p className="rounded-xl bg-[#FAFAFB] p-3 text-[12px] text-[#62646A]">
              {influencer.barterPreferences}
            </p>
          ) : null}
        </dl>
      </Shell>

      {influencer.brandCollaborations ? (
        <Shell title="Work">
          <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-[#62646A]">
            {influencer.brandCollaborations}
          </p>
        </Shell>
      ) : null}
    </>
  );
}

/** Job preferences and hiring badges for Hire Tech Talent candidates. */
export function TalentPreferences({
  profile,
}: {
  profile: Pick<
    ExpressProviderProfile,
    | "noticePeriod"
    | "workMode"
    | "preferredCities"
    | "openToRelocate"
    | "currentCompany"
    | "currentDesignation"
    | "startupReady"
    | "laidOff"
  >;
}) {
  return (
    <Shell title="Preferences">
      <dl className="mt-3 space-y-2.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#7A7D85]">Notice period</dt>
          <dd className="font-bold text-[#111827]">
            {profile.noticePeriod ? `${profile.noticePeriod} days` : "Not set"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#7A7D85]">Work mode</dt>
          <dd className="font-bold text-[#111827]">{profile.workMode || "Not set"}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#7A7D85]">Preferred cities</dt>
          <dd className="text-right font-bold text-[#111827]">
            {(profile.preferredCities ?? []).join(", ") || "Open"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[#7A7D85]">Open to relocate</dt>
          <dd className="font-bold text-[#111827]">{profile.openToRelocate ? "Yes" : "No"}</dd>
        </div>
        {profile.currentCompany ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-[#7A7D85]">Current</dt>
            <dd className="text-right font-bold text-[#111827]">
              {[profile.currentDesignation, profile.currentCompany].filter(Boolean).join(" · ")}
            </dd>
          </div>
        ) : null}
      </dl>
      {profile.startupReady || profile.laidOff ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {profile.startupReady ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
              Startup-ready
            </span>
          ) : null}
          {profile.laidOff ? (
            <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
              Laid-off talent
            </span>
          ) : null}
        </div>
      ) : null}
    </Shell>
  );
}
