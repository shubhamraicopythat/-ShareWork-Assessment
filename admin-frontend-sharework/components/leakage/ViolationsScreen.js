"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const REASONS = [
  { value: "", label: "All reasons" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "upi", label: "UPI" },
  { value: "link", label: "Link" },
];

const ACTIONS = [
  { value: "", label: "All actions" },
  { value: "blocked", label: "Blocked" },
  { value: "masked", label: "Masked" },
  { value: "warned", label: "Warned" },
];

function reasonLabel(log) {
  if (log.reasonCode === "PHONE_NUMBER" || log.detectedType === "phone") return "Phone number";
  if (log.reasonCode === "EMAIL_ADDRESS" || log.detectedType === "email") return "Email address";
  if (log.reasonCode === "UPI_ID" || log.detectedType === "upi") return "UPI";
  if (log.reasonCode === "EXTERNAL_LINK" || log.detectedType === "link") return "External link";
  return log.reasonCode || log.detectedType || "Unknown";
}

export default function ViolationsScreen() {
  const [incidents, setIncidents] = useState([]);
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [q, setQ] = useState("");
  const [detectedType, setDetectedType] = useState("");
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const filterKey = `${page}|${q}|${detectedType}|${action}`;
  const [trackedFilter, setTrackedFilter] = useState(filterKey);

  if (filterKey !== trackedFilter) {
    setTrackedFilter(filterKey);
    setLoading(true);
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page) });
    if (q.trim()) params.set("q", q.trim());
    if (detectedType) params.set("detectedType", detectedType);
    if (action) params.set("action", action);
    api(`/api/admin/moderation-incidents?page=${page}`)
      .then((res) => {
        if (!active) return;
        setIncidents(res.incidents ?? []);
      })
      .catch(() => {
        if (active) setIncidents([]);
      });
    api(`/api/admin/leakage-logs?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setLogs(res.logs ?? []);
        setTotal(res.total ?? res.logs?.length ?? 0);
        setPageSize(res.pageSize || 10);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load violations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, q, detectedType, action]);

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="max-w-[1400px] space-y-4">
      <div className="bg-[#0A0A0B] rounded-[20px] p-6 text-white">
        <h1 className="text-[18px] font-semibold">Chat Violations</h1>
        <p className="text-[12px] text-zinc-400 mt-1 max-w-[640px]">
          A qualifying chat event rejects the message, suspends the conversation, and places both accounts on a temporary hold.
          A permanent block is applied only for a high-confidence phone, email, or UPI share by the sender. Snippets are redacted.
        </p>
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
        }}
      >
        <input
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setPage(1);
          }}
          placeholder="Search provider or violation ID"
          className="h-9 min-w-[240px] flex-1 rounded-xl border border-zinc-200 px-3 text-[13px]"
        />
        <select
          value={detectedType}
          onChange={(event) => {
            setDetectedType(event.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-zinc-200 px-2 text-[13px]"
        >
          {REASONS.map((item) => (
            <option key={item.value || "all-reasons"} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-zinc-200 px-2 text-[13px]"
        >
          {ACTIONS.map((item) => (
            <option key={item.value || "all-actions"} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </form>

      {incidents.length > 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] overflow-hidden">
          <div className="px-4 py-3 text-[12px] font-medium text-zinc-500">Incidents</div>
          <div className="divide-y divide-zinc-100">
            {incidents.map((item) => (
              <Link key={item.id} href={`/violations/${item.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-zinc-50">
                <span className="text-[13px]">
                  {item.customer?.name || "Customer"} and {item.provider?.name || "Provider"}
                  <span className="ml-2 text-zinc-500">{item.status}</span>
                </span>
                <span className="text-[12px] text-zinc-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading violations…</p> : null}
      {!loading && !error && logs.length === 0 ? (
        <p className="text-[13px] text-zinc-500">No violations match these filters.</p>
      ) : null}

      {!loading && logs.length > 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr className="text-[11px] uppercase tracking-widest text-zinc-500">
                  <th className="px-4 py-3 font-medium">Provider</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {logs.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3">
                      <Link href={`/violations/${item.id}`} className="text-[13px] font-medium hover:underline">
                        {item.senderName || "User"}
                      </Link>
                      <div className="text-[11px] font-mono text-zinc-500">{item.senderId}</div>
                    </td>
                    <td className="px-4 py-3 text-[12px]">{reasonLabel(item)}</td>
                    <td className="px-4 py-3 text-[12px]">{item.action}</td>
                    <td className="px-4 py-3 text-[12px]">{item.accountBlocked ? "Blocked" : "Not blocked"}</td>
                    <td className="px-4 py-3 text-[12px] text-zinc-500">
                      {item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between text-[12px] text-zinc-500">
        <span>
          {total} violation{total === 1 ? "" : "s"}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="h-8 px-3 rounded-lg border border-zinc-200 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="h-8 px-2 leading-8">
            {page} / {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((current) => current + 1)}
            className="h-8 px-3 rounded-lg border border-zinc-200 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
