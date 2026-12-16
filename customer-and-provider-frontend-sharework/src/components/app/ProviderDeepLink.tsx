"use client";

import { useEffect } from "react";
import { Spinner } from "@/components/app/ui";
import { useSessionState } from "@/components/session/use-session";
import { isProviderId } from "@/lib/provider-link";

/**
 * Entry point for a shared profile link (`/providers/<id>`).
 * Signed-in visitors continue into the workspace profile; signed-out visitors
 * see the same profile inside the public Search route.
 */
export default function ProviderDeepLink({ id }: { id: string }) {
  const session = useSessionState();
  const providerId = isProviderId(id) ? id : "";

  useEffect(() => {
    if (session === undefined) return;
    if (!providerId) {
      window.location.replace("/search");
      return;
    }
    window.location.replace(
      session ? `/?provider=${providerId}` : `/search?provider=${providerId}`,
    );
  }, [providerId, session]);

  return (
    <div className="flex min-h-screen items-center justify-center gap-2 bg-white text-[13px] text-zinc-500">
      <Spinner className="h-4 w-4" />
      {providerId ? "Opening profile…" : "Profile not found."}
    </div>
  );
}
