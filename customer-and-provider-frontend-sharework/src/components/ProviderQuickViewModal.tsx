"use client";

import Link from "next/link";
import { initials, presetAvatar, providerHeadline, publicProviderName } from "@/lib/express";
import { useLocale } from "@/lib/i18n/LocaleContext";

/** Minimal provider shape the quick-view modal needs. DiscoveryProvider satisfies it. */
export type ProviderQuickView = {
  id: string;
  name: string;
  avatar?: string;
  title?: string;
  bio?: string;
  skills?: string[];
  startingPrice?: number | null;
};

export default function ProviderQuickViewModal({
  provider,
  onClose,
  onRequestSignIn,
}: {
  provider: ProviderQuickView | null;
  onClose: () => void;
  /** Called when "Sign in to chat" is clicked. When omitted, links to /?auth=login. */
  onRequestSignIn?: () => void;
}) {
  const { formatMoney, t } = useLocale();
  if (!provider) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Expert profile"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0e0e0f]/60 p-4 backdrop-blur-[8px]"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-[12px] border border-[#E4E5E7] bg-white p-6 shadow-[0_20px_80px_rgba(0,0,0,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E5E7] bg-[#F5F5F5] text-[#62646A] transition hover:bg-[#EFEFEF] hover:text-[#222325]"
        >
          ✕
        </button>
        <div>
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-zinc-900 text-[15px] font-bold text-white" style={{ background: presetAvatar(provider.avatar) ? "transparent" : undefined }}>
              {presetAvatar(provider.avatar) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={presetAvatar(provider.avatar) as string} alt="" className="h-full w-full object-cover" />
                          ) : (
                            initials(publicProviderName(provider.name))
                          )}
            </div>
            <div>
              <div className="text-[18px] font-extrabold text-[#222325]">
                {publicProviderName(provider.name)}
              </div>
              {providerHeadline(provider.title) ? (
                <div className="text-[13px] text-[#62646A]">{providerHeadline(provider.title)}</div>
              ) : null}
            </div>
          </div>
          {provider.bio ? (
            <p className="mt-4 text-[13px] leading-relaxed text-[#62646A]">{provider.bio}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(provider.skills ?? []).map((skill) => (
              <span
                key={skill}
                className="rounded-full border border-[#E4E5E7] bg-[#F5F5F5] px-2.5 py-1 text-[12px] text-[#404145]"
              >
                {skill}
              </span>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-[#E4E5E7] pt-4">
            <div>
              <span className="text-[12px] text-[#95979D]">{t("common.startingAt")}</span>
              <div className="text-[16px] font-extrabold text-[#222325]">
                {formatMoney(provider.startingPrice ?? 0)}
              </div>
            </div>
            {onRequestSignIn ? (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="rounded-[4px] bg-[#E11D25] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B01D4D]"
              >
                Sign in to chat
              </button>
            ) : (
              <Link
                href="/?auth=login"
                className="rounded-[4px] bg-[#E11D25] px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#B01D4D]"
              >
                Sign in to chat
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
