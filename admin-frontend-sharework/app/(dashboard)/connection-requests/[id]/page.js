"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import ConversationChatModal from "@/components/connection-requests/ConversationChatModal";

export default function ConnectionRequestDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [showChat, setShowChat] = useState(false);

  const load = async () => {
    const res = await api(`/api/admin/connection-requests/${id}`);
    setData(res);
  };

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api(`/api/admin/connection-requests/${id}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load this request.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const updateStatus = async (status) => {
    setBusy(true);
    setSuccess("");
    try {
      const res = await api(`/api/admin/connection-requests/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
      });
      setData(res);
      setReason("");
      setError("");
      setSuccess(`Status updated to ${status}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="text-[13px] text-zinc-500">Loading request…</p>;
  if (error && !data) return <p className="text-[13px] text-red-600">{error}</p>;

  const request = data?.request;
  if (!request) return <p className="text-[13px] text-zinc-500">No connection request.</p>;

  return (
    <div className="max-w-[860px] space-y-4">
      <Link href="/connection-requests" className="text-[13px] text-zinc-500 underline">
        Back to connection requests
      </Link>
      <div>
        <h1 className="text-[20px] font-semibold">Request {request.id}</h1>
        <p className="text-[13px] text-zinc-500">Created {formatDateTime(request.createdAt)}</p>
      </div>

      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="text-[13px] text-emerald-700">{success}</p> : null}

      <div className="bg-white border border-zinc-200 rounded-[20px] p-5 grid gap-3 sm:grid-cols-2 text-[13px]">
        <div>
          <div className="text-zinc-500">Status</div>
          <div className="font-medium capitalize">{request.status}</div>
        </div>
        <div>
          <div className="text-zinc-500">Availability at request</div>
          <div className="font-medium capitalize">{request.availability}</div>
        </div>
        <div>
          <div className="text-zinc-500">Current provider availability</div>
          <div className="font-medium capitalize">{request.currentAvailability}</div>
        </div>
        <div>
          <div className="text-zinc-500">Service</div>
          <div className="font-medium">{request.serviceName || "Not specified"}</div>
        </div>
        <div>
          <div className="text-zinc-500">Customer</div>
          <div className="font-medium">{request.customer?.name}</div>
          <div className="text-zinc-500">{request.customer?.email}</div>
        </div>
        <div>
          <div className="text-zinc-500">Provider</div>
          <div className="font-medium">{request.provider?.name}</div>
          <div className="text-zinc-500">{request.provider?.email}</div>
        </div>
        <div>
          <div className="text-zinc-500">Updated</div>
          <div>{formatDateTime(request.updatedAt)}</div>
        </div>
        <div>
          <div className="text-zinc-500">Conversation</div>
          <div className="break-all">{request.conversationId || "None"}</div>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-[20px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold">Conversation transcript</h2>
            <p className="text-[12px] text-zinc-500">
              View the complete chat between the customer and provider for this connection request.
            </p>
          </div>
          <button
            type="button"
            disabled={!request.conversationId}
            onClick={() => setShowChat(true)}
            className="h-9 px-3 rounded-lg bg-zinc-900 text-white text-[12px] font-medium disabled:opacity-50"
          >
            Show complete chat
          </button>
        </div>
        {!request.conversationId ? (
          <p className="text-[13px] text-zinc-500">No conversation is linked to this request yet.</p>
        ) : null}
      </div>

      {(request.allowedTransitions ?? []).length > 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] p-5 space-y-3">
          <p className="text-[13px] text-zinc-600">
            Mark connected only when the provider connection is confirmed. A conversation id alone is not confirmation.
          </p>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Reason, required context for a failed request"
            className="h-10 w-full rounded-xl border border-zinc-200 px-3 text-[13px]"
          />
          <div className="flex flex-wrap gap-2">
            {request.allowedTransitions.map((status) => (
              <button
                key={status}
                type="button"
                disabled={busy}
                onClick={() => updateStatus(status)}
                className="h-9 px-3 rounded-lg bg-zinc-900 text-white text-[12px] capitalize disabled:opacity-50"
              >
                Mark {status}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-zinc-500">This request is closed. No further status changes are available.</p>
      )}

      <div className="bg-white border border-zinc-200 rounded-[20px] p-5">
        <h2 className="text-[14px] font-semibold">Status history</h2>
        <div className="mt-3 space-y-2">
          {(request.statusHistory ?? []).length === 0 ? <p className="text-[13px] text-zinc-500">No history.</p> : null}
          {(request.statusHistory ?? []).map((entry, index) => (
            <div key={`${entry.at}-${index}`} className="text-[13px] text-zinc-700">
              <span className="capitalize font-medium">{entry.status}</span>
              <span className="text-zinc-500"> · {entry.source} · {formatDateTime(entry.at)}</span>
              {entry.reason ? <span> · {entry.reason}</span> : null}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-[20px] p-5">
        <h2 className="text-[14px] font-semibold">Notification delivery</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[11px] uppercase tracking-widest text-zinc-500">
                <th className="py-2 font-medium">Event</th>
                <th className="py-2 font-medium">Recipient</th>
                <th className="py-2 font-medium">Status</th>
                <th className="py-2 font-medium">Attempts</th>
              </tr>
            </thead>
            <tbody>
              {(data.notifications ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-3 text-[13px] text-zinc-500">No notification records.</td>
                </tr>
              ) : null}
              {(data.notifications ?? []).map((item) => (
                <tr key={item.id} className="border-t border-zinc-100 text-[13px]">
                  <td className="py-2">{item.event}</td>
                  <td className="py-2">{item.recipientEmail}</td>
                  <td className="py-2 capitalize">{item.status}{item.recoveryClosed ? " · closed" : ""}</td>
                  <td className="py-2">{item.attemptCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showChat && request.conversationId ? (
        <ConversationChatModal
          conversationId={request.conversationId}
          customer={request.customer}
          provider={request.provider}
          onClose={() => setShowChat(false)}
        />
      ) : null}
    </div>
  );
}
