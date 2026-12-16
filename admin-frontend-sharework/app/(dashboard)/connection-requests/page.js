"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const STATUSES = ["", "pending", "connecting", "connected", "failed"];

function statusClass(status) {
  if (status === "connected") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "connecting") return "bg-blue-50 text-blue-700 border-blue-200";
  if (status === "failed") return "bg-red-50 text-red-700 border-red-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

export default function ConnectionRequestsPage() {
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [requests, setRequests] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async (nextPage = 1, filters = { status, query, from, to }) => {
    const params = new URLSearchParams({ page: String(nextPage) });
    if (filters.status) params.set("status", filters.status);
    if (filters.query.trim()) params.set("q", filters.query.trim());
    if (filters.from) params.set("from", new Date(filters.from).toISOString());
    if (filters.to) params.set("to", new Date(filters.to).toISOString());
    const res = await api(`/api/admin/connection-requests?${params.toString()}`);
    setRequests(res.requests ?? []);
    setTotal(res.total ?? 0);
    setPage(res.page ?? nextPage);
    setPageSize(res.pageSize ?? 10);
  };

  useEffect(() => {
    let active = true;
    api("/api/admin/connection-requests?page=1")
      .then((res) => {
        if (!active) return;
        setRequests(res.requests ?? []);
        setTotal(res.total ?? 0);
        setPage(res.page ?? 1);
        setPageSize(res.pageSize ?? 10);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load connection requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const search = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      await load(1);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load connection requests.");
    } finally {
      setLoading(false);
    }
  };

  const changePage = async (nextPage) => {
    setLoading(true);
    try {
      await load(nextPage);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load connection requests.");
    } finally {
      setLoading(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold">Connection Requests</h1>
        <p className="text-[13px] text-zinc-500">Customer chat leads. Availability is the snapshot saved when the request was routed.</p>
      </div>

      <form onSubmit={search} className="bg-white border border-zinc-200 rounded-[20px] p-4 grid gap-3 md:grid-cols-5">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Request ID, customer, or provider"
          className="h-10 rounded-xl border border-zinc-200 px-3 text-[13px]"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-10 rounded-xl border border-zinc-200 px-3 text-[13px]"
        >
          {STATUSES.map((item) => (
            <option key={item || "all"} value={item}>
              {item || "All statuses"}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          className="h-10 rounded-xl border border-zinc-200 px-3 text-[13px]"
        />
        <input
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          className="h-10 rounded-xl border border-zinc-200 px-3 text-[13px]"
        />
        <button type="submit" className="h-10 rounded-xl bg-zinc-900 text-white text-[13px] font-medium">
          Search
        </button>
      </form>

      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading connection requests…</p> : null}

      {!loading && requests.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] p-8 text-[13px] text-zinc-500">No connection requests.</div>
      ) : null}

      {requests.length > 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr className="text-[11px] uppercase tracking-widest text-zinc-500">
                  <th className="px-5 py-3 font-medium">Request</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Provider</th>
                  <th className="px-5 py-3 font-medium">Service</th>
                  <th className="px-5 py-3 font-medium">Availability</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {requests.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3.5 text-[12px]">
                      <Link href={`/connection-requests/${item.id}`} className="font-medium text-zinc-900 underline">
                        {item.id}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-[13px]">
                      <div>{item.customer?.name}</div>
                      <div className="text-[11px] text-zinc-500">{item.customer?.email}</div>
                    </td>
                    <td className="px-5 py-3.5 text-[13px]">{item.provider?.name}</td>
                    <td className="px-5 py-3.5 text-[13px]">{item.serviceName || "Not specified"}</td>
                    <td className="px-5 py-3.5 text-[12px] capitalize">{item.availability}</td>
                    <td className="px-5 py-3.5">
                      <span className={`text-[11px] px-2 py-1 rounded-full border capitalize ${statusClass(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[12px] text-zinc-500">{formatDateTime(item.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between text-[13px] text-zinc-500">
        <span>
          {total} request{total === 1 ? "" : "s"}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => changePage(page - 1)}
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white disabled:opacity-50"
          >
            Previous
          </button>
          <span className="h-9 px-2 flex items-center">
            {page} / {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages || loading}
            onClick={() => changePage(page + 1)}
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
