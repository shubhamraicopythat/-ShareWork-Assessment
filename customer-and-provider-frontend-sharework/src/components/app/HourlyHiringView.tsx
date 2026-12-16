"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { useAsync } from "@/lib/use-async";
import { useSession } from "@/components/session/use-session";
import { ErrorNote, Loader } from "@/components/app/ui";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { formatDateTime } from "@/lib/constants";
import {
  addHourlyTimeEntry,
  decideHourlyTimeEntry,
  fetchHourlyHiringRequests,
  updateHourlyHiringStatus,
} from "@/lib/hourly";
import {
  publicProviderName,
  type ExpressHourlyHiringRequest,
  type ExpressHourlyTimeEntry,
} from "@/lib/express";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  accepted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200",
  completed: "bg-blue-50 text-blue-700 border-blue-200",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] ${
        STATUS_STYLES[status] ?? STATUS_STYLES.pending
      }`}
    >
      {status}
    </span>
  );
}

function TimeEntryRow({
  entry,
  canDecide,
  busy,
  onDecide,
}: {
  entry: ExpressHourlyTimeEntry;
  canDecide: boolean;
  busy: boolean;
  onDecide: (status: "approved" | "rejected") => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-zinc-200 bg-white px-3 py-2">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-zinc-800">
          {entry.hours} hour{entry.hours === 1 ? "" : "s"}
          <span className="ml-2 font-normal text-zinc-500">{entry.status}</span>
        </p>
        {entry.note ? <p className="mt-0.5 text-[11px] text-zinc-500">{entry.note}</p> : null}
        {entry.workedOn ? (
          <p className="mt-0.5 text-[10px] text-zinc-400">{formatDateTime(entry.workedOn)}</p>
        ) : null}
      </div>
      {canDecide && entry.status === "pending" ? (
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecide("approved")}
            className="h-7 rounded-[4px] bg-[#14A800] px-2 text-[11px] font-semibold text-white disabled:opacity-60"
          >
            Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDecide("rejected")}
            className="h-7 rounded-[4px] border border-zinc-200 px-2 text-[11px] font-semibold text-zinc-700 disabled:opacity-60"
          >
            Reject
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Hourly engagements workspace. Approving hours records them for the engagement;
 * it never charges a card and never touches project escrow.
 */
export default function HourlyHiringView() {
  const session = useSession();
  const { formatMoney } = useLocale();
  const isProvider = session?.user.role === "provider";
  const requestsQuery = useAsync(fetchHourlyHiringRequests, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { hours: string; note: string }>>({});

  const requests = requestsQuery.data ?? [];

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
      requestsQuery.reload();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not update the request."));
    } finally {
      setBusy(null);
    }
  };

  const updateDraft = (id: string, change: Partial<{ hours: string; note: string }>) =>
    setDrafts((current) => {
      const base = current[id] ?? { hours: "", note: "" };
      return { ...current, [id]: { ...base, ...change } };
    });

  const logHours = async (request: ExpressHourlyHiringRequest) => {
    const draft = drafts[request.id] ?? { hours: "", note: "" };
    const hours = Number(draft.hours);
    if (!Number.isFinite(hours) || hours < 0.25) {
      setError(new Error("Record at least 0.25 hours."));
      return;
    }
    await run(`log-${request.id}`, async () => {
      await addHourlyTimeEntry(request.id, {
        hours,
        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
      });
      setDrafts((current) => ({ ...current, [request.id]: { hours: "", note: "" } }));
    });
  };

  if (requestsQuery.loading && requests.length === 0) {
    return <Loader label="Loading hourly engagements…" />;
  }

  return (
    <div className="mx-auto max-w-[1000px] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold tracking-[-0.01em] text-[#222325]">
            <Clock size={18} aria-hidden="true" />
            Hourly engagements
          </h1>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-[#62646A]">
            {isProvider
              ? "Accept hourly requests and record the hours you worked. The customer approves each entry; nothing is charged automatically."
              : "Requested hourly work, the agreed rate and every hour recorded by the provider. Approve hours to confirm the work."}
          </p>
        </div>
      </div>

      {requestsQuery.error ? <ErrorNote error={requestsQuery.error} className="mt-4" /> : null}
      {error ? <ErrorNote error={error} className="mt-4" /> : null}

      {requests.length === 0 ? (
        <div className="mt-6 rounded-[12px] border border-dashed border-[#E4E5E7] bg-[#FAFAFA] px-6 py-12 text-center">
          <p className="text-[14px] font-semibold text-[#222325]">No hourly engagements yet.</p>
          <p className="mt-1 text-[12.5px] text-[#62646A]">
            {isProvider
              ? "Turn on hourly hiring in your profile to receive hourly requests."
              : "Open an expert with an hourly rate and send an hourly hiring request."}
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {requests.map((request) => {
            const peerName = isProvider
              ? request.customerName || "Customer"
              : publicProviderName(request.providerName);
            const draft = drafts[request.id] ?? { hours: "", note: "" };
            const approvedValue =
              (Number(request.approvedHours) || 0) * (Number(request.hourlyRate) || 0);
            return (
              <article key={request.id} className="rounded-[12px] border border-[#E4E5E7] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-bold text-[#222325]">{peerName}</h2>
                      <StatusBadge status={request.status} />
                    </div>
                    <p className="mt-1 text-[12px] text-[#62646A]">
                      {formatMoney(request.hourlyRate)}/hour · {request.estimatedHours} estimated hour
                      {request.estimatedHours === 1 ? "" : "s"} · {request.expectedDuration}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#7A7D85]">
                      Estimated cost
                    </div>
                    <div className="text-[17px] font-extrabold text-[#111827]">
                      {formatMoney(request.estimatedTotal)}
                    </div>
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-[#3F4145]">
                  {request.workDescription}
                </p>

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-[#62646A]">
                  <span>
                    Agreed rate snapshot: <strong>{formatMoney(request.hourlyRate)}/hour</strong>
                  </span>
                  <span>
                    Approved hours: <strong>{request.approvedHours ?? 0}</strong>
                  </span>
                  <span>
                    Submitted hours: <strong>{request.submittedHours ?? 0}</strong>
                  </span>
                  <span>
                    Approved value: <strong>{formatMoney(approvedValue)}</strong>
                  </span>
                </div>

                {(request.timeEntries ?? []).length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#95979D]">
                      Recorded hours
                    </p>
                    {(request.timeEntries ?? []).map((entry) => (
                      <TimeEntryRow
                        key={entry.id}
                        entry={entry}
                        canDecide={!isProvider}
                        busy={busy === `entry-${entry.id}`}
                        onDecide={(status) =>
                          void run(`entry-${entry.id}`, () =>
                            decideHourlyTimeEntry(request.id, entry.id, status),
                          )
                        }
                      />
                    ))}
                  </div>
                ) : null}

                {isProvider && request.status === "pending" ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy === `status-${request.id}`}
                      onClick={() =>
                        void run(`status-${request.id}`, () =>
                          updateHourlyHiringStatus(request.id, "accepted"),
                        )
                      }
                      className="h-9 rounded-[6px] bg-[#14A800] px-4 text-[12px] font-semibold text-white disabled:opacity-60"
                    >
                      Accept request
                    </button>
                    <button
                      type="button"
                      disabled={busy === `status-${request.id}`}
                      onClick={() =>
                        void run(`status-${request.id}`, () =>
                          updateHourlyHiringStatus(request.id, "rejected"),
                        )
                      }
                      className="h-9 rounded-[6px] border border-zinc-200 px-4 text-[12px] font-semibold text-zinc-700 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                ) : null}

                {isProvider && request.status === "accepted" ? (
                  <div className="mt-4 rounded-[8px] border border-zinc-200 bg-[#FAFAFA] p-3">
                    <p className="text-[12px] font-semibold text-zinc-800">Record hours</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        value={draft.hours}
                        onChange={(e) => updateDraft(request.id, { hours: e.target.value })}
                        inputMode="decimal"
                        placeholder="Hours, e.g. 2.5"
                        className="h-9 w-32 rounded-[6px] border border-zinc-300 px-2 text-[12px] outline-none focus:border-zinc-900"
                      />
                      <input
                        value={draft.note}
                        onChange={(e) => updateDraft(request.id, { note: e.target.value })}
                        placeholder="What was done (optional)"
                        className="h-9 min-w-0 flex-1 rounded-[6px] border border-zinc-300 px-2 text-[12px] outline-none focus:border-zinc-900"
                      />
                      <button
                        type="button"
                        disabled={busy === `log-${request.id}`}
                        onClick={() => void logHours(request)}
                        className="h-9 rounded-[6px] bg-[#222325] px-3 text-[12px] font-semibold text-white disabled:opacity-60"
                      >
                        {busy === `log-${request.id}` ? "Saving…" : "Add hours"}
                      </button>
                      <button
                        type="button"
                        disabled={busy === `status-${request.id}`}
                        onClick={() =>
                          void run(`status-${request.id}`, () =>
                            updateHourlyHiringStatus(request.id, "completed"),
                          )
                        }
                        className="h-9 rounded-[6px] border border-zinc-200 px-3 text-[12px] font-semibold text-zinc-700 disabled:opacity-60"
                      >
                        Mark complete
                      </button>
                    </div>
                    <p className="mt-2 text-[10.5px] text-zinc-500">
                      Hours are submitted for customer approval. No payment is taken from this screen.
                    </p>
                  </div>
                ) : null}

                {!isProvider && (request.status === "pending" || request.status === "accepted") ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={busy === `status-${request.id}`}
                      onClick={() =>
                        void run(`status-${request.id}`, () =>
                          updateHourlyHiringStatus(request.id, "cancelled"),
                        )
                      }
                      className="h-8 rounded-[6px] border border-zinc-200 px-3 text-[11.5px] font-semibold text-zinc-700 disabled:opacity-60"
                    >
                      Cancel request
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
