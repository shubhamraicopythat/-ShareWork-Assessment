"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

const FILTERS = [
  ["pending", "Pending"],
  ["changes_requested", "Corrections"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["", "All"],
];

function text(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function FieldList({ title, rows }) {
  return (
    <div className="rounded-xl border border-zinc-200 p-3">
      <h3 className="text-[13px] font-semibold">{title}</h3>
      <dl className="mt-2 space-y-2 text-[12px]">
        {rows.length === 0 ? <p className="text-zinc-500">No changes in this section.</p> : null}
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-zinc-500">{row.label}</dt>
            <dd className="font-medium break-words">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function ProfileChangesPage() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("request") || "";
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState([]);
  const [selectedId, setSelectedId] = useState(requestedId);
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const chooseStatus = (value) => {
    setLoading(true);
    setPage(1);
    setStatus(value);
  };

  const chooseRequest = (id) => {
    setDetail(null);
    setSelectedId(id);
  };

  const load = async (nextPage = page, nextStatus = status) => {
    const params = new URLSearchParams({ page: String(nextPage) });
    if (nextStatus) params.set("status", nextStatus);
    const result = await api(`/api/admin/provider-change-requests?${params.toString()}`);
    setRows(result.requests || []);
    setTotal(result.total || 0);
    setPage(result.page || nextPage);
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: "1" });
    if (status) params.set("status", status);
    api(`/api/admin/provider-change-requests?${params.toString()}`)
      .then((result) => {
        if (!active) return;
        setRows(result.requests || []);
        setTotal(result.total || 0);
        setPage(result.page || 1);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Could not load change requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    api(`/api/admin/provider-change-requests/${selectedId}`)
      .then((result) => {
        if (!active) return;
        setDetail(result);
        setReason(result.request?.reviewReason || "");
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Could not open this request.");
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const decide = async (action) => {
    if (!detail?.request || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const path = `/api/admin/provider-change-requests/${detail.request.id}/${action}`;
      const body = { generation: detail.request.generation };
      if (action !== "approve") body.reason = reason.trim();
      const result = await api(path, { method: "POST", body: JSON.stringify(body) });
      setSuccess(result.changed === false ? "This decision was already recorded." : "Decision saved. The email is sent separately.");
      setDetail((current) => (current ? { ...current, request: result.request } : current));
      await load();
    } catch (err) {
      setError(err.message || "Could not save the decision.");
    } finally {
      setBusy(false);
    }
  };

  const request = detail?.request;
  const proposed = request?.proposed || {};
  const current = detail?.current || {};
  const pending = request?.status === "pending";
  const profileRows = Object.entries(proposed.profile || {}).map(([label, value]) => ({
    label,
    value: `${text(current[label])} → ${text(value)}`,
  }));
  const availabilityRows = Object.entries(proposed.availability || {}).map(([label, value]) => ({
    label,
    value: `${text(current.availability?.[label])} → ${text(value)}`,
  }));

  return (
    <div className="p-6">
      <h1 className="text-[20px] font-semibold">Profile changes</h1>
      <p className="mt-1 text-[13px] text-zinc-500">
        Compare the approved profile with the provider’s proposal. Approval is the only action that updates live data.
      </p>
      {error ? <p className="mt-3 text-[13px] text-red-600">{error}</p> : null}
      {success ? <p className="mt-3 text-[13px] text-green-700">{success}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            onClick={() => chooseStatus(value)}
            className={`h-8 rounded-full px-3 text-[12px] ${status === value ? "bg-zinc-900 text-white" : "border border-zinc-200"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="rounded-2xl border border-zinc-200 bg-white">
          {loading ? <p className="p-4 text-[13px] text-zinc-500">Loading…</p> : null}
          {!loading && rows.length === 0 ? <p className="p-4 text-[13px] text-zinc-500">No requests.</p> : null}
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => chooseRequest(row.id)}
              className={`block w-full border-b border-zinc-100 px-4 py-3 text-left ${selectedId === row.id ? "bg-zinc-50" : ""}`}
            >
              <div className="text-[13px] font-medium">{row.providerName || "Provider"}</div>
              <div className="text-[12px] text-zinc-500">{row.providerEmail}</div>
              <div className="mt-1 text-[11px] uppercase tracking-wide text-zinc-500">
                {row.status} · version {row.generation}
              </div>
            </button>
          ))}
          <div className="flex items-center justify-between p-3 text-[12px]">
            <button type="button" disabled={page <= 1} onClick={() => load(page - 1)} className="disabled:opacity-40">
              Previous
            </button>
            <span>{total} total</span>
            <button type="button" disabled={page * 10 >= total} onClick={() => load(page + 1)} className="disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
          {!request ? <p className="text-[13px] text-zinc-500">Select a request.</p> : null}
          {request ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold">{detail.provider?.name}</h2>
                <p className="text-[12px] text-zinc-500">
                  {detail.provider?.email} · account {detail.provider?.providerApprovalStatus || "legacy"} · request {request.status} · version {request.generation}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <FieldList title="Profile fields" rows={profileRows} />
                <FieldList title="Availability" rows={availabilityRows} />
              </div>
              <div className="grid gap-3 md:grid-cols-2 text-[12px]">
                <div className="rounded-xl border border-zinc-200 p-3">
                  <h3 className="font-semibold">Gigs</h3>
                  {(proposed.gigs || []).length === 0 ? <p className="mt-2 text-zinc-500">No gig changes.</p> : null}
                  {(proposed.gigs || []).map((op, index) => (
                    <p key={`${op.op}-${op.gigId || index}`} className="mt-2">
                      {op.op} {op.gig?.title || op.gigId || ""}
                    </p>
                  ))}
                </div>
                <div className="rounded-xl border border-zinc-200 p-3">
                  <h3 className="font-semibold">Add-ons</h3>
                  {(proposed.addons || []).length === 0 ? <p className="mt-2 text-zinc-500">No add-on changes.</p> : null}
                  {(proposed.addons || []).map((op, index) => (
                    <p key={`${op.op}-${op.addonId || index}`} className="mt-2">
                      {op.op} {op.addon?.name || op.addonId || ""}
                    </p>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-[13px] font-semibold">Decision history</h3>
                <ul className="mt-2 space-y-1 text-[12px] text-zinc-600">
                  {(request.history || []).map((item, index) => (
                    <li key={`${item.action}-${item.generation}-${index}`}>
                      Version {item.generation}: {item.action}
                      {item.reason ? ` — ${item.reason}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              {pending ? (
                <div className="space-y-2">
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    placeholder="Reason for rejection or corrections"
                    className="min-h-[88px] w-full rounded-xl border border-zinc-200 p-3 text-[13px]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => decide("approve")} className="h-9 rounded-xl bg-zinc-900 px-3 text-[13px] text-white disabled:opacity-50">
                      Approve
                    </button>
                    <button type="button" disabled={busy || !reason.trim()} onClick={() => decide("corrections")} className="h-9 rounded-xl border border-zinc-300 px-3 text-[13px] disabled:opacity-50">
                      Request corrections
                    </button>
                    <button type="button" disabled={busy || !reason.trim()} onClick={() => decide("reject")} className="h-9 rounded-xl bg-red-600 px-3 text-[13px] text-white disabled:opacity-50">
                      Reject
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
