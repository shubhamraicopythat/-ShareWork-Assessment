"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, MessageSquare, X } from "lucide-react";
import { formatInr } from "@/lib/format";
import UserAvatar from "@/components/users/UserAvatar";

function FieldRow({ item }) {
  const missing = item.required ? !item.filled : false;
  const optionalMissing = !item.required && !item.filled;
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        item.filled
          ? "border-emerald-100 bg-emerald-50/40"
          : missing
            ? "border-red-100 bg-red-50/40"
            : "border-zinc-200 bg-zinc-50/60"
      }`}
    >
      <div className="flex items-start gap-2">
        {item.filled ? (
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : missing ? (
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
        ) : (
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-zinc-300" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] font-medium text-zinc-800">{item.label}</span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                item.filled
                  ? "bg-emerald-100 text-emerald-700"
                  : missing
                    ? "bg-red-100 text-red-700"
                    : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {item.filled ? (item.required ? "Filled" : "Offered") : missing ? "Missing" : "Not set"}
            </span>
          </div>
          <p
            className={`mt-1 whitespace-pre-wrap break-words text-[11.5px] leading-5 ${
              item.filled ? "max-h-28 overflow-y-auto text-zinc-600" : "text-zinc-400"
            }`}
          >
            {item.value || (optionalMissing ? "Not offered" : "Not filled")}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function UserDetailsModal({
  user,
  detail,
  onClose,
  onApprove,
  onReject,
  onMessage,
  busy,
}) {
  const [feedback, setFeedback] = useState(null);
  const [messageSent, setMessageSent] = useState(false);
  if (!user) return null;

  const profile = detail?.profile;
  const gigs = detail?.gigs ?? [];
  const projects = detail?.projects ?? [];
  const review = detail?.profileReview ?? null;
  const missing = review?.missingRequired ?? [];
  const sections = [...new Set((review?.fields ?? []).map((item) => item.section))];
  const suggested = missing.length
    ? `Please update the following fields in your provider profile before we can approve it: ${missing
        .map((item) => item.label)
        .join(", ")}.`
    : "";
  const feedbackText = feedback ?? suggested;
  const isProvider = user.rawRole === "provider";
  const awaitingDecision = isProvider && ["pending", "rejected"].includes(user.providerApprovalStatus);

  const sendMessage = async () => {
    const message = feedbackText.trim();
    if (!message || busy) return;
    const sent = await onMessage?.(user, message);
    if (sent) {
      setFeedback("");
      setMessageSent(true);
    }
  };

  const reject = () => {
    const reason = feedbackText.trim();
    if (reason && !busy) onReject?.(user, reason);
  };

  return (
    <div className="fixed -top-4 inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative h-full w-full max-w-[520px] overflow-y-auto bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white p-6">
          <h3 className="font-semibold">User Detail</h3>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          <div className="flex items-center gap-4">
            <UserAvatar name={user.name} src={user.avatar} size={56} className="h-14 w-14" />
            <div>
              <div className="text-[16px] font-semibold">{user.name}</div>
              <div className="text-[12px] text-zinc-500">
                {user.email} • {user.role}
              </div>
              <div className="mt-2 flex gap-2">
                <span className={`rounded-full px-2 py-1 text-[11px] ${user.isBanned ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                  {user.isBanned ? "Banned" : "Active"}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-[12px]">
            <div className="flex justify-between">
              <span className="text-zinc-500">Phone</span>
              <span className="font-medium">{user.phone || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Joined</span>
              <span className="font-medium">{user.joined || "—"}</span>
            </div>
            {isProvider ? (
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Approval</span>
                <span className="font-medium">{user.reviewLabel || "Legacy"}</span>
              </div>
            ) : null}
            {user.providerRejectionReason ? (
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Rejection reason</span>
                <span className="text-right font-medium">{user.providerRejectionReason}</span>
              </div>
            ) : null}
            {isProvider && user.providerApprovalStatus == null ? (
              <p className="text-[12px] text-zinc-500">No approval field. Existing visibility is unchanged.</p>
            ) : null}
            {user.bannedReason ? (
              <div className="flex justify-between">
                <span className="text-zinc-500">Ban reason</span>
                <span className="font-medium">{user.bannedReason}</span>
              </div>
            ) : null}
            {profile?.totalSpent != null ? (
              <div className="flex justify-between">
                <span className="text-zinc-500">Total spent</span>
                <span className="font-medium">{formatInr(profile.totalSpent)}</span>
              </div>
            ) : null}
            {profile?.totalEarnings != null ? (
              <div className="flex justify-between">
                <span className="text-zinc-500">Earnings</span>
                <span className="font-medium">{formatInr(profile.totalEarnings)}</span>
              </div>
            ) : null}
            {profile?.rating != null ? (
              <div className="flex justify-between">
                <span className="text-zinc-500">Rating</span>
                <span className="font-medium">{profile.rating} ({profile.reviewsCount ?? 0})</span>
              </div>
            ) : null}
          </div>

          {isProvider ? (
            <div className="border-t border-zinc-200 pt-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-[13px] font-semibold">Profile completeness</h4>
                  <p className="mt-0.5 text-[11.5px] text-zinc-500">
                    Every profile field must be filled before this provider can be approved.
                  </p>
                </div>
                {review ? (
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${review.complete ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                    {review.completedRequired}/{review.totalRequired} required
                  </span>
                ) : null}
              </div>

              {review ? (
                <>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full ${review.complete ? "bg-emerald-500" : "bg-amber-500"}`}
                      style={{ width: `${Math.round((review.completedRequired / Math.max(1, review.totalRequired)) * 100)}%` }}
                    />
                  </div>
                  {missing.length > 0 ? (
                    <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-amber-700">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {missing.length} required {missing.length === 1 ? "field is" : "fields are"} missing. Approval is disabled until the provider updates the profile.
                    </p>
                  ) : (
                    <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      All required fields are filled.
                    </p>
                  )}

                  <div className="mt-4 space-y-4">
                    {sections.map((section) => (
                      <div key={section}>
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-400">{section}</p>
                        <div className="space-y-1.5">
                          {review.fields
                            .filter((item) => item.section === section)
                            .map((item) => <FieldRow key={item.key} item={item} />)}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : detail === null ? (
                <p className="mt-3 text-[12px] text-zinc-500">Checking every profile field…</p>
              ) : (
                <p className="mt-3 text-[12px] text-red-600">Profile completeness could not be checked.</p>
              )}
            </div>
          ) : null}

          {gigs.length > 0 ? (
            <div>
              <h4 className="mb-2 text-[13px] font-semibold">Gigs</h4>
              <div className="space-y-2">
                {gigs.map((gig) => (
                  <div key={gig.id} className="rounded-xl border border-zinc-200 p-3 text-[12px]">
                    <div className="font-medium">{gig.title}</div>
                    <div className="text-zinc-500">{gig.category} • {gig.isActive ? "Active" : "Inactive"}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {projects.length > 0 ? (
            <div>
              <h4 className="mb-2 text-[13px] font-semibold">Projects</h4>
              <div className="space-y-2">
                {projects.map((project) => (
                  <div key={project.id} className="rounded-xl border border-zinc-200 p-3 text-[12px]">
                    <div className="font-medium">{project.title}</div>
                    <div className="text-zinc-500">{project.status} • {formatInr(project.fixedPrice)}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {detail === null ? <p className="text-[12px] text-zinc-500">Loading detail…</p> : null}

          {awaitingDecision ? (
            <div className="space-y-3 border-t border-zinc-200 pt-4">
              <button
                type="button"
                disabled={busy || !review?.complete}
                onClick={() => onApprove?.(user)}
                className="h-9 w-full rounded-xl bg-zinc-900 text-[13px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "Working…" : "Approve provider"}
              </button>
              {!review?.complete ? (
                <p className="text-center text-[11px] text-zinc-500">
                  {review
                    ? "Ask the provider to complete the missing fields before approving."
                    : "Wait for the field check before approving."}
                </p>
              ) : null}

              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-zinc-700">
                  <MessageSquare className="h-3.5 w-3.5" /> Message to provider
                </span>
                <textarea
                  value={feedbackText}
                  onChange={(event) => {
                    setFeedback(event.target.value);
                    setMessageSent(false);
                  }}
                  maxLength={500}
                  placeholder="Tell the provider what needs to be corrected."
                  className="min-h-[96px] w-full rounded-xl border border-zinc-200 p-3 text-[13px] outline-none focus:border-zinc-900"
                />
                <span className="mt-1 block text-[10.5px] text-zinc-400">
                  The message appears in the provider&apos;s in-app notifications and opens their profile.
                </span>
              </label>
              {messageSent ? (
                <p className="flex items-center gap-1.5 text-[11.5px] text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Message sent to the provider.
                </p>
              ) : null}
              <button
                type="button"
                disabled={busy || !feedbackText.trim()}
                onClick={sendMessage}
                className="h-9 w-full rounded-xl border border-zinc-300 bg-white text-[13px] font-medium text-zinc-800 disabled:opacity-40"
              >
                Send update message
              </button>
              {user.providerApprovalStatus === "pending" ? (
                <button
                  type="button"
                  disabled={busy || !feedbackText.trim()}
                  onClick={reject}
                  className="h-9 w-full rounded-xl bg-red-600 text-[13px] font-medium text-white disabled:opacity-40"
                >
                  Reject provider
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
