"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";

export default function ViolationDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const [incident, setIncident] = useState(null);
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [seenId, setSeenId] = useState(id);

  if (id !== seenId) {
    setSeenId(id);
    setLoading(true);
    setError("");
    setNotice("");
  }

  const reload = () => {
    setLoading(true);
    setReloadKey((value) => value + 1);
  };

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api(`/api/admin/moderation-incidents/${id}`)
      .then((res) => {
        if (!active) return;
        setIncident(res.incident ?? null);
        setLog(null);
        setError("");
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        api(`/api/admin/leakage-logs/${id}`)
          .then((res) => {
            if (!active) return;
            setIncident(null);
            setLog(res.log ?? null);
            setError("");
          })
          .catch((err) => {
            if (!active) return;
            setError(err instanceof Error ? err.message : "Could not load this violation.");
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      });
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const override = async (userId, action) => {
    if (!incident || !userId) return;
    const reason = window.prompt("Reason for this decision");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setNotice("");
    try {
      await api(`/api/admin/moderation-incidents/${incident.id}/override`, {
        method: "POST",
        body: JSON.stringify({ userId, action, reason: reason.trim() }),
      });
      setNotice(action === "restore" ? "Account updated. The conversation was not reopened." : "Decision recorded.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record that decision.");
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    if (!incident?.conversationId) return;
    const reason = window.prompt("Reason for reopening this conversation");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      await api(`/api/admin/conversations/${incident.conversationId}/reopen`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setNotice("Conversation reopened. Account states were not changed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reopen this conversation.");
    } finally {
      setBusy(false);
    }
  };

  const keepBlocked = async () => {
    setBusy(true);
    setNotice("");
    try {
      await api(`/api/admin/leakage-logs/${id}/keep-blocked`, { method: "POST" });
      setNotice("Provider remains blocked. Violation history was kept.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record that decision.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!log?.senderId) return;
    setBusy(true);
    setNotice("");
    try {
      await api(`/api/admin/users/${log.senderId}/ban`, {
        method: "PUT",
        body: JSON.stringify({ isBanned: false }),
      });
      setConfirmRestore(false);
      setNotice("Provider account restored. Past violations are still on record.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore this provider.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[860px] space-y-4">
      <Link href="/violations" className="text-[12px] text-zinc-500 hover:text-zinc-900">
        Back to Chat Violations
      </Link>
      <h1 className="text-[18px] font-semibold">Violation</h1>
      {loading ? <p className="text-[13px] text-zinc-500">Loading violation…</p> : null}
      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {notice ? <p className="text-[13px] text-emerald-700">{notice}</p> : null}
      {!loading && !log && !incident && !error ? <p className="text-[13px] text-zinc-500">Violation not found.</p> : null}
      {incident ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] p-5 space-y-3 text-[13px]">
          <Row label="Incident" value={incident.id} />
          <Row label="Status" value={incident.status} />
          <Row label="Outcome" value={incident.outcome || "—"} />
          <Row label="Initiator" value={incident.initiatorId} />
          <Row label="Customer" value={`${incident.customer?.name || "Customer"} · ${incident.customer?.id || ""} · ${incident.customer?.moderationStatus || ""}`} />
          <Row label="Provider" value={`${incident.provider?.name || "Provider"} · ${incident.provider?.id || ""} · ${incident.provider?.moderationStatus || ""}`} />
          <Row label="Customer decision" value={incident.customerOutcome} />
          <Row label="Provider decision" value={incident.providerOutcome} />
          <Row label="Deadline" value={incident.resolveAt ? new Date(incident.resolveAt).toLocaleString() : "—"} />
          <Row label="Exception" value={incident.exceptionReason || "—"} />
          <div>
            <div className="text-[11px] uppercase tracking-widest text-zinc-500">Events</div>
            <ul className="mt-1 space-y-2">
              {(incident.events || []).map((event) => (
                <li key={event.id}>
                  {event.actorRole} {event.actorId} · {event.ruleId} · {event.confidence}
                  <div className="text-zinc-600">{event.maskedContent || "Redacted"}</div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-zinc-500">Notifications</div>
            {(incident.alerts || []).length === 0 ? <p className="mt-1 text-zinc-600">No notification claim yet.</p> : (
              <ul className="mt-1 space-y-1">
                {incident.alerts.map((alert, index) => (
                  <li key={`${alert.kind}-${alert.channel}-${index}`}>{alert.kind} {alert.channel}: {alert.status}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => override(incident.customer?.id, "restore")} className="h-9 px-4 rounded-xl border border-zinc-200 text-[13px]">Restore customer</button>
            <button type="button" disabled={busy} onClick={() => override(incident.provider?.id, "restore")} className="h-9 px-4 rounded-xl border border-zinc-200 text-[13px]">Restore provider</button>
            <button type="button" disabled={busy} onClick={() => override(incident.customer?.id, "keep")} className="h-9 px-4 rounded-xl border border-zinc-200 text-[13px]">Keep customer</button>
            <button type="button" disabled={busy} onClick={() => override(incident.provider?.id, "keep")} className="h-9 px-4 rounded-xl border border-zinc-200 text-[13px]">Keep provider</button>
            <button type="button" disabled={busy} onClick={reopen} className="h-9 px-4 rounded-xl bg-zinc-900 text-white text-[13px]">Reopen conversation</button>
          </div>
        </div>
      ) : null}
      {log ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] p-5 space-y-3 text-[13px]">
          <Row label="Violation ID" value={log.id} />
          <Row label="Provider" value={log.senderName || "User"} />
          <Row label="Provider ID" value={log.senderId || "—"} />
          <Row label="Conversation" value={log.conversationId || "—"} />
          <Row label="Message" value="Not stored. Rejected messages have no message ID." />
          <Row label="Reason" value={log.reasonCode || log.detectedType || "—"} />
          <Row label="Masked snippet" value={log.maskedContent || "—"} />
          <Row label="Action" value={log.action || "—"} />
          <Row label="Delivery" value={log.deliveryBlocked ? "Blocked" : "Allowed"} />
          <Row label="Account block on this event" value={log.accountBlocked ? "Yes" : "No"} />
          <Row label="Current account" value={log.senderBanned ? "Blocked" : "Active"} />
          <Row label="Violation count" value={String(log.violationCount ?? 0)} />
          <Row label="Source" value={log.source || "automatic"} />
          <Row label="Detected" value={log.createdAt ? new Date(log.createdAt).toLocaleString() : "—"} />
          <div>
            <div className="text-[11px] uppercase tracking-widest text-zinc-500">Notifications</div>
            {(log.alerts ?? []).length === 0 ? (
              <p className="mt-1 text-zinc-600">No admin alert was recorded for this violation.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {log.alerts.map((alert, index) => (
                  <li key={`${alert.channel}-${index}`}>
                    {alert.channel}: {alert.status}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={busy || !log.senderBanned}
              onClick={keepBlocked}
              className="h-9 px-4 rounded-xl border border-zinc-200 text-[13px] disabled:opacity-40"
            >
              Keep blocked
            </button>
            <button
              type="button"
              disabled={busy || !log.senderBanned}
              onClick={() => setConfirmRestore(true)}
              className="h-9 px-4 rounded-xl bg-zinc-900 text-white text-[13px] disabled:opacity-40"
            >
              Restore provider
            </button>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmRestore}
        title="Restore this provider?"
        body="The account can send messages again. Violation history stays. Conversations already blocked by leakage stay blocked."
        confirmLabel="Restore"
        busy={busy}
        onCancel={() => setConfirmRestore(false)}
        onConfirm={restore}
      />
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-widest text-zinc-500">{label}</div>
      <div className="mt-1 break-all text-zinc-800">{value}</div>
    </div>
  );
}
