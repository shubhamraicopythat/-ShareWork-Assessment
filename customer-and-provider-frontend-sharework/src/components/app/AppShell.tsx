"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  MessageSquare,
  FolderKanban,
  Package,
  CreditCard,
  Clock,
  DollarSign,
  Menu,
  Search,
  Bell,
  Briefcase,
  Check,
  Globe,
  X,
} from "@/components/icons/HtmlIcons";
import Logo from "@/components/Logo";
import { useSessionState } from "@/components/session/use-session";
import { Spinner } from "@/components/app/ui";
import { useSpaNav, type SpaView } from "@/components/app/SpaNav";
import { api } from "@/lib/api";
import { logout } from "@/lib/auth";
import { presetAvatar } from "@/lib/express";
import { chatNotificationsFor, chatUnreadTotal } from "@/lib/chat-notifications";
import { useAsync } from "@/lib/use-async";
import { reloadInbox } from "@/lib/inbox";
import { useInbox } from "@/lib/use-inbox";
import { markThreadRead } from "@/lib/chat";
import {
  clearNotificationsCache,
  dismissNotification,
  fetchNotifications,
  reloadNotifications,
} from "@/lib/notifications";
import { connectChatSocket } from "@/lib/socket";
import { ChatRequestNotice } from "@/components/app/ChatRequestNotice";
import LocaleSwitcher from "@/components/i18n/LocaleSwitcher";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { LogOut, User2 } from "lucide-react";

const ESCROW_STEPS = ["Chat", "Agreement", "Escrow Locked", "Delivery", "Payment"] as const;

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

/**
 * Map a notification to the workspace view it should open.
 * Backend notifications carry a `link` like `/conversations/<id>` or `/projects/<id>`
 * left over from the old multi-page routing, so translate it into SPA navigation
 * and fall back to the notification `type` when the link is missing or unknown.
 */
function notificationTarget(
  item: { type?: string; link?: string },
  role: string,
): { view: SpaView; extra?: { inboxName?: string; projectId?: string } } | null {
  const [head, id = ""] = (item.link ?? "").replace(/^\/+/, "").split("/").filter(Boolean);

  if (head === "conversations" && OBJECT_ID.test(id)) {
    return { view: "messages", extra: { inboxName: id } };
  }
  if (head === "projects") {
    return OBJECT_ID.test(id) ? { view: "projects", extra: { projectId: id } } : { view: "projects" };
  }
  if (head === "payments" && role === "customer") return { view: "payments" };
  if (head === "earnings" && role === "provider") return { view: "earnings" };
  if (head === "gigs" && role === "provider") return { view: "gigs" };
  if (head === "profile" && role === "provider") return { view: "profile" };

  if (item.type === "message") return { view: "messages" };
  if (item.type === "agreement" || item.type === "escrow" || item.type === "deliverable" || item.type === "review") {
    return { view: "projects" };
  }
  if (item.type === "payment") return { view: role === "provider" ? "earnings" : "payments" };
  return null;
}

export function AppShell({
  children,
  requireAuth = true,
}: {
  children: ReactNode;
  requireAuth?: boolean;
}) {
  const spa = useSpaNav();
  const goAuth = spa.goAuth;
  const goLanding = spa.goLanding;
  const session = useSessionState();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [bellNote, setBellNote] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const bellRef = useRef<HTMLDivElement | null>(null);
  const inbox = useInbox(session?.user.id);
  const notes = useAsync(
    () => fetchNotifications(session?.user.id),
    [session?.user.id],
  );

  useEffect(() => {
    if (!session?.user.id) {
      clearNotificationsCache();
    }
  }, [session?.user.id]);
  
  // Handle click outside for user menu dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    if (userMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [userMenuOpen]);

  // Handle click outside for the notifications popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setBellNote(false);
      }
    }
    if (bellNote) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [bellNote]);
  // Chat entries: one per conversation with its own unread count. Never one per message.
  const chatNotes = chatNotificationsFor(inbox.data?.conversations, session?.user.id);
  const unreadTotal = chatUnreadTotal(inbox.data?.conversations, session?.user.id);
  const unreadNotes = notes.data?.unreadCount ?? 0;
  // Bell = total unread messages across all chats + other unread notification types.
  const bellCount = unreadTotal + unreadNotes;
  const refreshInbox = inbox.reload;
  // Cutting a chat entry clears that thread's unread count on the server, so it
  // cannot come back — not on the next reload, and not after signing in again.
  const cutChatNote = async (conversationId: string) => {
    await markThreadRead(conversationId, session?.user.id);
  };
  // Cutting an activity notification marks it dismissed for this user for good.
  const cutActivityNote = async (notificationId: string) => {
    try {
      await dismissNotification(session?.user.id, notificationId);
    } catch {
      /* keep the row visible; the badge refreshes on the next fetch */
    }
    notes.reload();
  };

  useEffect(() => {
    if (!requireAuth) return;
    if (session === undefined) return;
    if (!session) goAuth("login");
    else if (session.user.role === "admin") goLanding();
  }, [requireAuth, session, goAuth, goLanding]);

  useEffect(() => {
    const socket = connectChatSocket();
    if (!socket) return undefined;
    const userId = session?.user.id;
    // Force a refresh on (re)connect: messages that arrived while the socket was
    // down are not replayed, so the cached unread counts would stay stale.
    const onConnect = () => {
      void reloadInbox(userId).catch(() => undefined);
    };
    socket.on("new_message", refreshInbox);
    socket.on("connect", onConnect);
    return () => {
      socket.off("new_message", refreshInbox);
      socket.off("connect", onConnect);
    };
  }, [session?.user.id, refreshInbox]);

  if (requireAuth && (session === undefined || !session || session.user.role === "admin")) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-white text-[13px] text-zinc-500">
        <Spinner className="h-5 w-5" />
        Checking your session…
      </div>
    );
  }

  if (!session) return null;

  const isCustomer = session.user.role === "customer";
  const accentHex = isCustomer ? "#2563EB" : "#14A800";

  const nav: { label: string; view: SpaView; icon: typeof Search }[] = isCustomer
    ? [
        { label: t("nav.discover"), view: "discover", icon: Search },
        { label: t("nav.gallery"), view: "gallery", icon: Globe },
        { label: t("nav.messages"), view: "messages", icon: MessageSquare },
        { label: t("nav.myProjects"), view: "projects", icon: FolderKanban },
        { label: t("nav.hourly"), view: "hourly", icon: Clock },
        { label: t("nav.payments"), view: "payments", icon: CreditCard },
      ]
    : [
        { label: t("nav.dashboard"), view: "dashboard", icon: LayoutDashboard },
        { label: t("nav.gigs"), view: "gigs", icon: Package },
        { label: t("nav.addons"), view: "addons", icon: Briefcase },
        { label: t("nav.messages"), view: "messages", icon: MessageSquare },
        { label: t("nav.projects"), view: "projects", icon: FolderKanban },
        { label: t("nav.hourly"), view: "hourly", icon: Clock },
        { label: t("nav.earnings"), view: "earnings", icon: DollarSign },
        { label: t("nav.availability"), view: "availability", icon: Clock },
      ];

  const crumb =
    spa.view === "freelancer"
      ? "discover"
      : spa.view === "gigs"
        ? "gigs"
        : spa.view === "gallery"
          ? "live projects"
          : spa.view;

  const sidebar = (
    <div className="flex h-full w-[280px] shrink-0 flex-col border-r border-[#E4E5E7] bg-white">
      <div className="flex h-[56px] items-center justify-between border-b border-[#E4E5E7] px-5">
        <button
          type="button"
          onClick={() => spa.setView(isCustomer ? "discover" : "dashboard")}
          className="flex items-center gap-2 font-bold"
        >
          <Logo />
        </button>
        <span
          className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
          style={{ background: accentHex }}
        >
          {isCustomer ? t("common.customer").toUpperCase() : t("common.provider").toUpperCase()}
        </span>
      </div>

      <div className="flex-1 overflow-auto px-3 py-4">
        <p className="mb-3 px-3 text-[11px] font-bold tracking-[0.12em] text-[#95979D]">{t("nav.workspace")}</p>
        <nav aria-label="Workspace" className="space-y-1">
          {nav.map((item) => {
            const active =
              spa.view === item.view || (item.view === "discover" && spa.view === "freelancer") || (item.view === "messages" && spa.view === "messages");
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => {
                  spa.setView(item.view);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-[4px] px-3 py-2.5 text-[14px] font-semibold transition ${
                  active ? "bg-[#222325] text-white" : "text-[#62646A] hover:bg-[#F5F5F5] hover:text-[#222325]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon size={18} />
                  {item.label}
                </span>
                {item.view === "messages" && unreadTotal > 0 && (
                  <span className="rounded-full bg-[#14A800] px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {unreadTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-8 px-1">
          <p className="mb-3 px-2 text-[11px] font-bold tracking-[0.12em] text-[#95979D]">ESCROW FLOW</p>
          <div className="space-y-3 text-[13px]">
            {ESCROW_STEPS.map((step, i) => {
              const current = i === 0;
              const done = false;
              return (
                <div key={step} className="flex items-center gap-2.5">
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold ${
                      done
                        ? "border-[#14A800] bg-[#14A800] text-white"
                        : current
                          ? "border-[#222325] bg-white text-[#222325]"
                          : "border-[#E4E5E7] bg-white text-[#B5B6BA]"
                    }`}
                  >
                    {done ? <Check size={14} /> : step[0]}
                  </div>
                  <span className={current ? "font-bold text-[#222325]" : done ? "text-[#404145]" : "text-[#95979D]"}>
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 px-2 text-[11px] leading-4 text-[#95979D]">
            Steps fill in from a live project. Chat is the starting point until an agreement is funded.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="relative flex h-screen overflow-hidden bg-white"
      style={{ fontFamily: "Macan, Work Sans, Inter, sans-serif" }}
    >
      <aside className={`${open ? "" : "-translate-x-full md:translate-x-0"} absolute z-50 h-full transition md:static`}>{sidebar}</aside>

      {open && (
        <button type="button" className="fixed inset-0 z-40 bg-black/30 transition duration-300 md:hidden" aria-label="Close menu" onClick={() => setOpen(false)} />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#E4E5E7] bg-white px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="rounded-[4px] border border-[#E4E5E7] p-1.5 md:hidden"
              aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={16} />
            </button>
            <div className="hidden items-center gap-2 text-[13px] text-[#95979D] md:flex">
              <span className="font-bold text-[#222325]/80 uppercase">{crumb}</span>
            </div>
            <div className="truncate text-[14px] font-bold text-[#222325]/80 uppercase ml-1.5 md:hidden">{crumb}</div>
          </div>
          <div className="relative flex items-center gap-3">
            <LocaleSwitcher showLabel />
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellNote((value) => !value)}
                className="relative flex h-8 w-8 items-center justify-center rounded-[8px] border border-zinc-200 hover:bg-zinc-50"
                aria-label={bellCount > 0 ? `Notifications, ${bellCount} unread` : "Notifications"}
                aria-expanded={bellNote}
                aria-haspopup="menu"
              >
                <Bell size={16} />
                {bellCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[14px] rounded-full bg-red-600 px-1 text-[9px] text-white">
                    {bellCount}
                  </span>
                ) : null}
              </button>
              {bellNote ? (
                <div className="absolute right-0 top-10 z-20 w-72 rounded-[8px] border border-zinc-200 bg-white p-3 text-[11px] text-zinc-600 shadow-sm">
                  {notes.loading ? <p>Loading…</p> : null}
                  {notes.error ? <p className="text-red-600">{notes.error.message}</p> : null}
                  {chatNotes.length === 0 && (notes.data?.notifications ?? []).length === 0 && !notes.loading ? (
                    <p>No notifications.</p>
                  ) : null}
                  <div className="max-h-64 space-y-2 overflow-auto">
                    {chatNotes.length > 0 ? (
                      <p className="px-1 pt-0.5 text-[10px] font-bold tracking-[0.1em] text-zinc-400 uppercase">Messages</p>
                    ) : null}
                    {chatNotes.map((chat) => (
                      <div key={chat.id} className="relative">
                        <button
                          type="button"
                          className="block w-full rounded border border-zinc-100 p-2 pr-7 text-left transition hover:bg-zinc-50"
                          onClick={() => {
                            setBellNote(false);
                            spa.setView("messages", { inboxName: chat.conversationId });
                          }}
                          aria-label={`${chat.name}, ${chat.count} unread ${chat.count === 1 ? "message" : "messages"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate font-medium text-zinc-900">{chat.name}</span>
                            <span className="shrink-0 rounded-full bg-[#14A800] px-1.5 text-[10px] font-bold text-white">
                              {chat.count}
                            </span>
                          </div>
                          <div className="truncate">{chat.lastMessage || "New message"}</div>
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void cutChatNote(chat.conversationId);
                          }}
                          aria-label={`Cut notification from ${chat.name}`}
                          title="Cut — won't show again"
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-800"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                    {chatNotes.length > 0 && (notes.data?.notifications ?? []).length > 0 ? (
                      <p className="px-1 pt-1 text-[10px] font-bold tracking-[0.1em] text-zinc-400 uppercase">Activity</p>
                    ) : null}
                    {(notes.data?.notifications ?? []).map((item) => (
                      <div key={item.id} className="relative">
                        <button
                          type="button"
                          className="block w-full rounded border border-zinc-100 p-2 pr-7 text-left transition hover:bg-zinc-50"
                          onClick={async () => {
                            setBellNote(false);
                            const target = notificationTarget(item, session.user.role);
                            if (target) spa.setView(target.view, target.extra);
                            if (!item.isRead) {
                              try {
                                await api(`/api/notifications/${item.id}/read`, { method: "PATCH" });
                              } catch {
                                /* navigation already happened; the badge refreshes on the next fetch */
                              }
                              await reloadNotifications(session.user.id);
                              notes.reload();
                            }
                          }}
                        >
                          <div className="font-medium text-zinc-900">{item.title}</div>
                          <div>{item.message}</div>
                          <div className="text-zinc-400">{item.isRead ? "Read" : "Unread"}</div>
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void cutActivityNote(item.id);
                          }}
                          aria-label={`Cut notification: ${item.title}`}
                          title="Cut — won't show again"
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-200 hover:text-zinc-800"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-[11px] font-bold text-white transition hover:opacity-90"
              style={{ background: presetAvatar(session.user.avatar) ? "transparent" : accentHex }}
              aria-label="Account menu"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
            >
              {presetAvatar(session.user.avatar) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={presetAvatar(session.user.avatar) as string} alt="" className="h-full w-full object-cover" />
              ) : (
                session.user.name.slice(0, 1).toUpperCase()
              )}
            </button>
            {userMenuOpen && (
              <div
                ref={(el) => { userMenuRef.current = el; }}
                className="absolute right-0 top-full mt-2 z-50 min-w-[180px] rounded-[8px] border border-zinc-200 bg-white py-1 shadow-lg"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    spa.setView("profile");
                    setUserMenuOpen(false);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-[13px] text-[#222325] hover:bg-zinc-50"
                >
                  <User2 size={14}/>
                  Profile
                </button>


                <button
                  type="button"
                  role="menuitem"
                  onClick={async () => {
                    await logout();
                    spa.goLanding();
                    setUserMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-[13px] hover:text-red-600 text-red-600/80 hover:bg-zinc-50"
                >
                  <LogOut size={14}/>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-auto overflow-x-hidden bg-[#FCFCFC]">
          <ChatRequestNotice />
          {children}
        </div>
      </div>
    </div>
  );
}

export function MarketplaceFrame({ children }: { children: ReactNode }) {
  return <AppShell requireAuth>{children}</AppShell>;
}
