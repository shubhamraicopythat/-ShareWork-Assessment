"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import { ErrorNote, Loader } from "@/components/app/ui";
import { apiProjectStatusLabel, type ExpressProject, type ExpressUser } from "@/lib/express";
import { useSpaNav } from "@/components/app/SpaNav";
import { useLocale } from "@/lib/i18n/LocaleContext";

/**
 * Each project card is tinted by where the project stands, so a customer can
 * scan the list without reading each status pill: money still owed or work not
 * started reads yellow, active work reads blue, finished work reads green.
 */
const CARD_TONE: Record<string, { card: string; pill: string }> = {
  discussion: {
    card: "border-amber-200 bg-amber-50/70 hover:border-amber-300",
    pill: "bg-amber-100 text-amber-800",
  },
  agreement_pending: {
    card: "border-amber-200 bg-amber-50/70 hover:border-amber-300",
    pill: "bg-amber-100 text-amber-800",
  },
  escrow_funded: {
    card: "border-sky-200 bg-sky-50/60 hover:border-sky-300",
    pill: "bg-sky-100 text-sky-800",
  },
  in_progress: {
    card: "border-sky-200 bg-sky-50/60 hover:border-sky-300",
    pill: "bg-sky-100 text-sky-800",
  },
  delivered: {
    card: "border-indigo-200 bg-indigo-50/60 hover:border-indigo-300",
    pill: "bg-indigo-100 text-indigo-800",
  },
  completed: {
    card: "border-emerald-200 bg-emerald-50/70 hover:border-emerald-300",
    pill: "bg-emerald-100 text-emerald-800",
  },
  cancelled: {
    card: "border-zinc-200 bg-zinc-50 hover:border-zinc-300",
    pill: "bg-zinc-200 text-zinc-700",
  },
  disputed: {
    card: "border-red-200 bg-red-50/60 hover:border-red-300",
    pill: "bg-red-100 text-red-800",
  },
};

const FALLBACK_TONE = {
  card: "border-zinc-200 bg-white hover:border-zinc-300",
  pill: "bg-zinc-100 text-zinc-700",
};

export default function ProjectsList({ role }: { role: "customer" | "provider" | "admin" }) {
  const { formatMoney } = useLocale();
  const spa = useSpaNav();
  const queryRole = role === "provider" ? "provider" : "customer";
  const { data, loading, error } = useAsync<{ projects: ExpressProject[] }>(
    () => api(`/api/projects?role=${queryRole}`),
    [queryRole],
  );
  const list = useMemo(() => data?.projects ?? [], [data]);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    const ids = [...new Set(list.map((p) => (queryRole === "provider" ? p.customerId : p.providerId)))];
    if (ids.length === 0) return;
    let active = true;
    Promise.all(
      ids.map(async (id) => {
        try {
          const res = await api<{ user: ExpressUser }>(`/api/users/${id}/profile`);
          return [id, res.user?.name ?? ""] as const;
        } catch {
          return [id, ""] as const;
        }
      }),
    ).then((rows) => {
      if (!active) return;
      setNames(Object.fromEntries(rows));
    });
    return () => {
      active = false;
    };
  }, [list, queryRole]);

  return (
    <div className="p-6">
      <div className="space-y-3">
        {error ? <ErrorNote error={error} /> : null}
        {loading ? (
          <Loader label="Loading projects…" />
        ) : list.length === 0 && !error ? (
          <p className="text-[13px] text-[#62646A]">No projects yet. Start a chat and send a Final Agreement to create one.</p>
        ) : (
          list.map((p) => {
            const otherId = queryRole === "provider" ? p.customerId : p.providerId;
            const otherName = names[otherId] || (queryRole === "provider" ? "Customer" : "Provider");
            const tone = CARD_TONE[p.status] ?? FALLBACK_TONE;
            const statusLabel = apiProjectStatusLabel(p.status);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => spa.setView("projects", { projectId: p.id })}
                className={`block w-full rounded-[12px] border p-4 text-left transition-colors ${tone.card}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#222325]">{p.title}</p>
                    <p className="mt-1 truncate text-[12px] text-[#62646A]">
                      {queryRole === "provider" ? "For" : "With"} {otherName}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone.pill}`}>
                    {statusLabel}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#404145]">
                  <span className="font-semibold">{formatMoney(p.fixedPrice)}</span>
                  <span className="text-[#95979D]">•</span>
                  <span>{p.timelineDays} days</span>
                  {p.escrow?.status === "locked" ? (
                    <>
                      <span className="text-[#95979D]">•</span>
                      <span className="text-emerald-700">Escrow funded</span>
                    </>
                  ) : p.status === "agreement_pending" ? (
                    <>
                      <span className="text-[#95979D]">•</span>
                      <span className="text-amber-700">Awaiting escrow</span>
                    </>
                  ) : null}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
