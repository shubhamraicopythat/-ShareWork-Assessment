"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { UNREAD_MESSAGES_POLL_MS, useUnreadMessages } from "@/lib/unread-messages";
import ConversationChatModal from "@/components/connection-requests/ConversationChatModal";

const PAGE_SIZE = 20;

const partyOf = (conversation, role) =>
  (conversation.participants ?? []).find((participant) => participant?.role === role) ?? null;

/** Pure fetch so effects only touch state inside promise callbacks. */
async function fetchConversations(page, query) {
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (query.trim()) params.set("q", query.trim());
  const res = await api(`/api/admin/conversations?${params.toString()}`);
  return {
    conversations: res.conversations ?? [],
    total: res.total ?? 0,
    page: res.page ?? page,
  };
}

export default function MessagesPage() {
  const [query, setQuery] = useState("");
  const [conversations, setConversations] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openChat, setOpenChat] = useState(null);
  const unreadMessages = useUnreadMessages();
  const viewRef = useRef({ page: 1, query: "" });

  const show = (data) => {
    viewRef.current = { page: data.page, query: viewRef.current.query };
    setConversations(data.conversations);
    setTotal(data.total);
    setPage(data.page);
  };

  useEffect(() => {
    let active = true;
    fetchConversations(1, "")
      .then((data) => {
        if (!active) return;
        show(data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load conversations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Admin is REST-only, so keep unread badges live on an interval.
    const timer = setInterval(() => {
      const view = viewRef.current;
      fetchConversations(view.page, view.query)
        .then((data) => {
          if (active) show(data);
        })
        .catch(() => undefined);
    }, UNREAD_MESSAGES_POLL_MS);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const search = async (event) => {
    event.preventDefault();
    setLoading(true);
    viewRef.current = { page: 1, query };
    try {
      show(await fetchConversations(1, query));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  };

  const changePage = async (nextPage) => {
    setLoading(true);
    try {
      show(await fetchConversations(nextPage, viewRef.current.query));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold">Messages</h1>
        <p className="text-[13px] text-zinc-500">
          Every customer ↔ provider chat on the platform. Unread badges track messages neither
          participant has opened yet — {unreadMessages} unread right now.
        </p>
      </div>

      <form onSubmit={search} className="bg-white border border-zinc-200 rounded-[20px] p-4 flex gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Participant name, email, or last message"
          className="h-10 flex-1 rounded-xl border border-zinc-200 px-3 text-[13px]"
        />
        <button type="submit" className="h-10 px-4 rounded-xl bg-zinc-900 text-white text-[13px] font-medium">
          Search
        </button>
      </form>

      {error ? <p className="text-[13px] text-red-600">{error}</p> : null}
      {loading ? <p className="text-[13px] text-zinc-500">Loading conversations…</p> : null}

      {!loading && conversations.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] p-8 text-[13px] text-zinc-500">
          No conversations.
        </div>
      ) : null}

      {conversations.length > 0 ? (
        <div className="bg-white border border-zinc-200 rounded-[20px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr className="text-[11px] uppercase tracking-widest text-zinc-500">
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Provider</th>
                  <th className="px-5 py-3 font-medium">Last message</th>
                  <th className="px-5 py-3 font-medium">Unread</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                  <th className="px-5 py-3 font-medium">Chat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {conversations.map((conversation) => {
                  const customer = partyOf(conversation, "customer");
                  const provider = partyOf(conversation, "provider");
                  return (
                    <tr key={conversation.id} className="hover:bg-zinc-50/70">
                      <td className="px-5 py-3.5 text-[13px]">
                        <div>{customer?.name || "Unknown customer"}</div>
                        <div className="text-[11px] text-zinc-500">{customer?.email || ""}</div>
                      </td>
                      <td className="px-5 py-3.5 text-[13px]">
                        <div>{provider?.name || "Unknown provider"}</div>
                        <div className="text-[11px] text-zinc-500">{provider?.email || ""}</div>
                      </td>
                      <td className="px-5 py-3.5 text-[13px] text-zinc-600 max-w-[280px] truncate">
                        {conversation.lastMessage || "No messages yet"}
                      </td>
                      <td className="px-5 py-3.5 text-[12px]">
                        {conversation.unread > 0 ? (
                          <span className="inline-flex min-w-[20px] justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                            {conversation.unread}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[12px] text-zinc-500">
                        {formatDateTime(conversation.lastMessageAt || conversation.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-[12px]">
                        <button
                          type="button"
                          onClick={() => setOpenChat({ conversation, customer, provider })}
                          className="h-8 px-3 rounded-lg border border-zinc-200 bg-white text-[12px] font-medium hover:bg-zinc-50"
                        >
                          View chat
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between text-[13px] text-zinc-500">
        <span>
          {total} conversation{total === 1 ? "" : "s"}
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

      {openChat ? (
        <ConversationChatModal
          conversationId={openChat.conversation.id}
          customer={openChat.customer}
          provider={openChat.provider}
          onClose={() => setOpenChat(null)}
        />
      ) : null}
    </div>
  );
}
