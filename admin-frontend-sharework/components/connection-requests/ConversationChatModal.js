"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 100;

function initials(name) {
  const letters = String(name || "SW")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return letters || "SW";
}

export default function ConversationChatModal({ conversationId, customer, provider, onClose }) {
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  const fetchPage = useCallback(
    async (nextPage) => {
      const res = await api(
        `/api/admin/conversations/${conversationId}/messages?page=${nextPage}&limit=${PAGE_SIZE}`,
      );
      return { messages: res.messages ?? [], total: res.total ?? 0 };
    },
    [conversationId],
  );

  useEffect(() => {
    if (!conversationId) return undefined;
    let active = true;
    fetchPage(1)
      .then((res) => {
        if (!active) return;
        setMessages(res.messages);
        setTotal(res.total);
        setPage(1);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load this conversation.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, fetchPage]);

  useEffect(() => {
    if (!loadingMore) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loadingMore]);

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchPage(page + 1);
      setMessages((current) => [...current, ...res.messages]);
      setTotal(res.total);
      setPage((current) => current + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more messages.");
    } finally {
      setLoadingMore(false);
    }
  };

  const partyFor = (senderId) => {
    if (customer?.id && senderId === customer.id) return { name: customer.name, role: "customer" };
    if (provider?.id && senderId === provider.id) return { name: provider.name, role: "provider" };
    return { name: "Unknown", role: "" };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex h-[80vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[20px] border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-200 p-5">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold">Complete conversation</div>
            <div className="truncate text-[11px] text-zinc-500">
              {customer?.name || "Customer"} ↔ {provider?.name || "Provider"} · {conversationId}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50 p-4">
          {loading ? <p className="text-[13px] text-zinc-500">Loading conversation…</p> : null}
          {!loading && error ? <p className="text-[13px] text-red-600">{error}</p> : null}
          {!loading && !error && messages.length === 0 ? (
            <p className="text-[13px] text-zinc-500">No messages in this conversation yet.</p>
          ) : null}

          {messages.map((message) => {
            const party = partyFor(message.senderId);
            const fromCustomer = party.role === "customer";
            const fromProvider = party.role === "provider";

            if (message.type === "system_agreement") {
              const agreement = message.agreement;
              return (
                <div key={message.id} className="mx-auto max-w-[85%] rounded-[12px] border border-zinc-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold">
                      Final Agreement • {agreement?.title || "Untitled"}
                    </span>
                    <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-white">
                      {(agreement?.status || "pending").toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-zinc-600">
                    <div>Price: ₹{agreement?.fixedPrice ?? "—"}</div>
                    <div>Timeline: {agreement?.timelineDays ?? "—"} days</div>
                    {agreement?.scope ? <div className="col-span-2">Scope: {agreement.scope}</div> : null}
                  </div>
                  <div className="mt-2 text-[10px] text-zinc-400">{formatDateTime(message.createdAt)}</div>
                </div>
              );
            }

            return (
              <div key={message.id} className={`flex gap-2 ${fromProvider ? "justify-end" : "justify-start"}`}>
                {!fromProvider ? (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-white">
                    {initials(party.name)}
                  </div>
                ) : null}
                <div className={`max-w-[75%] ${fromProvider ? "text-right" : ""}`}>
                  <div className="mb-1 text-[10px] font-medium text-zinc-500">
                    {party.name}
                    <span className="ml-1 capitalize text-zinc-400">{party.role}</span>
                  </div>
                  <div
                    className={`inline-block whitespace-pre-wrap break-words rounded-[12px] px-3 py-2 text-left text-[13px] ${
                      fromProvider
                        ? "rounded-tr-[2px] bg-emerald-600 text-white"
                        : fromCustomer
                          ? "rounded-tl-[2px] border border-zinc-200 bg-white text-zinc-900"
                          : "border border-zinc-200 bg-white text-zinc-900"
                    }`}
                  >
                    {message.content}
                    {message.fileUrl || message.file ? (
                      <a
                        href={message.fileUrl ?? message.file?.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`mt-2 block text-[12px] underline ${
                          fromProvider ? "text-white" : "text-blue-700"
                        }`}
                      >
                        {message.file?.originalName || message.fileName || "Open attachment"}
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-1 text-[10px] text-zinc-400">{formatDateTime(message.createdAt)}</div>
                </div>
                {fromProvider ? (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                    {initials(party.name)}
                  </div>
                ) : null}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 p-3 text-[11px] text-zinc-500">
          <span>
            {messages.length} of {total} messages
          </span>
          {messages.length < total ? (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-3 text-[11px] font-medium disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more messages"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
