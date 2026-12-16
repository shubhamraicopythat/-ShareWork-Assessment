"use client";

import { useState } from "react";
import { useSession } from "@/components/session/use-session";
import { isProviderId, providerShareUrl } from "@/lib/provider-link";

/** Only this category gets a shareable public profile link. */
export const SHARE_LINK_CATEGORY = "Influencers Marketing";

/**
 * The provider's own shareable profile link. Only the profile owner sees it,
 * and only when their category is Influencers Marketing.
 */
export default function ShareProfileLink({
  id,
  categories,
}: {
  id: string;
  categories?: string[];
}) {
  const session = useSession();
  const [copied, setCopied] = useState(false);
  const url = providerShareUrl(id);
  const canShare = (categories ?? []).includes(SHARE_LINK_CATEGORY);

  if (!isProviderId(id) || !url || !canShare || session?.user.id !== id) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-[12px] border border-zinc-200 bg-white p-4">
      <div className="text-[13px] font-semibold">Your profile link</div>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
        Share this anywhere. Signed-in customers open your profile; everyone else
        sees it in Search and can sign in to chat with you.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          readOnly
          value={url}
          aria-label="Your profile link"
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 rounded-[8px] border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] text-zinc-700"
        />
        <button
          type="button"
          onClick={() => void copy()}
          className="shrink-0 rounded-[8px] px-3 py-1.5 text-[11px] font-semibold text-white"
          style={{ background: "#14A800" }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
