"use client";

import {
  useSyncExternalStore,
  useEffect,
  useMemo,
  useRef,
  useState,           
} from "react";
import type { FormEvent } from "react";
import { useUnsavedChangesGroup } from "@/navigation/useUnsavedChangesGroup";
import { Paperclip, Send, X } from "@/components/icons/HtmlIcons";
import { useSpaNav } from "@/components/app/SpaNav";
import { ApiError, api } from "@/lib/api";
import { openStoredFile, validateUploadFile } from "@/lib/files";
import { useAsync } from "@/lib/use-async";
import { CATEGORY_BASE_PRICES, feeBreakdown, formatDateTime, packagesForCategory } from "@/lib/constants";
import { useSession } from "@/components/session/use-session";
import { ErrorNote } from "@/components/app/ui";
import { markThreadRead, otherParticipant, unreadFor } from "@/lib/chat";
import { AgreementAddonPanel } from "@/components/app/AgreementAddonPanel";
import { AgreementsDropdown } from "@/components/app/AgreementsDropdown";
import { ChatSkeletonLoader } from "@/components/app/ChatSkeletonLoader";
import { useInbox } from "@/lib/use-inbox";
import {
  ArrowLeft,
  Check,
  FilePlus2,
  FileText,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
} from "lucide-react";
import { FeeBreakdown } from "@/components/app/FeeBreakdown";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { connectChatSocket, joinConversationRoom } from "@/lib/socket";
import { confirmProjectPayment, fundProjectEscrow } from "@/lib/payments";
import {
  formatInr,
  initials,
  isObjectId,
  publicProviderName,
  type ExpressAgreement,
  type ExpressAgreementsResponse,
  type ExpressConversation,
  type ExpressGig,
  type ExpressGigPackage,
  type ExpressMessage,
  type ExpressMessagesResponse,
  type ExpressProject,
} from "@/lib/express";

const EMPTY_CONVERSATIONS: ExpressConversation[] = [];

const BELOW_LG_QUERY = "(max-width: 1023px)";

function subscribeBelowLg(onChange: () => void) {
  const query = window.matchMedia(BELOW_LG_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The project-details panel is a static column at `lg` and above, a slide-over sheet below it. */
function useIsBelowLg() {
  return useSyncExternalStore(
    subscribeBelowLg,
    () => window.matchMedia(BELOW_LG_QUERY).matches,
    () => false,
  );
}

/** One icon in the collapsed project-details rail on the right edge of the chat. */
function DetailsRailButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[#62646A] transition-colors hover:bg-zinc-100 hover:text-[#222325]"
    >
      {children}
    </button>
  );
}

function asError(err: unknown, fallback: string) {
  return err instanceof Error ? err : new Error(fallback);
}

function isAccountBlock(message: string) {
  return /account (has been|is) blocked|temporarily restricted|permanently blocked/i.test(message);
}

function locksComposer(error: unknown) {
  if (error instanceof ApiError) {
    return Boolean(error.accountBlocked || error.accountHeld || error.conversationBlocked || error.code === "ACCOUNT_BLOCKED" || error.code === "ACCOUNT_HELD" || error.code === "CONVERSATION_BLOCKED" || error.code === "LEAKAGE_BLOCKED");
  }
  return false;
}

type RestrictionNotice = "hold" | "permanent" | "conversation";

function restrictionNoticeFrom(payload: { accountBlocked?: boolean; accountHeld?: boolean; conversationBlocked?: boolean; code?: string }): RestrictionNotice | null {
  if (payload.accountHeld || payload.code === "ACCOUNT_HELD") return "hold";
  if (payload.accountBlocked || payload.code === "ACCOUNT_BLOCKED") return "permanent";
  if (payload.conversationBlocked || payload.code === "CONVERSATION_BLOCKED" || payload.code === "LEAKAGE_BLOCKED") return "conversation";
  return null;
}

function AgreementModal({
  conversationId,
  category,
  packages,
  onClose,
  onCreated,
}: {
  conversationId: string;
  category: string | null;
  packages?: ExpressGigPackage[];
  onClose: () => void;
  onCreated: (message: ExpressMessage) => void;
}) {
  const session = useSession();
  const accent = session?.user.role === "provider" ? "#16A34A" : "#2563EB";
  // One provider works in one category at a time: the profile category sets the default
  // price, and every package they published on a gig is offered alongside it.
  const providerId = session?.user.id ?? "";
  const me = useAsync<{ profile: { categories?: string[] } | null }>(
    () => api<{ profile: { categories?: string[] } | null }>("/api/users/me"),
    [],
  );
  const providerGigs = useAsync<{ gigs: ExpressGig[] }>(
    () =>
      providerId
        ? api<{ gigs: ExpressGig[] }>(`/api/providers/${providerId}/gigs`)
        : Promise.resolve({ gigs: [] }),
    [providerId],
  );
  const providerCategory = me.data?.profile?.categories?.[0]?.trim() || category?.trim() || "";
  const priceOptions = useMemo(() => {
    const options: Array<{ id: string; label: string; price: number }> = [];
    const seen = new Set<string>();
    const addOption = (id: string, label: string, price: number) => {
      if (!Number.isFinite(price) || seen.has(id)) return;
      seen.add(id);
      options.push({ id, label, price });
    };

    // Always listed first, and selected by default: the fixed price of the category
    // the provider currently has on their profile.
    const categoryBase = providerCategory ? CATEGORY_BASE_PRICES[providerCategory] : undefined;
    const fallbackBase = packagesForCategory(providerCategory || "AI Chatbots")[0].price;
    addOption(
      "category-fixed",
      providerCategory ? `${providerCategory} • Fixed price` : "Fixed price",
      Number.isFinite(categoryBase) ? Number(categoryBase) : fallbackBase,
    );

    // Every package the provider listed in their gigs, even when two share a price.
    const gigs = providerGigs.data?.gigs ?? [];
    gigs.forEach((gig) => {
      (gig.packages ?? []).forEach((pkg, index) => {
        addOption(`gig-${gig.id}-${index}`, `${gig.title} • ${pkg.name}`, pkg.fixedPrice);
      });
    });
    // Until the gig list arrives, fall back to the packages of the gig this chat came from.
    if (gigs.length === 0) {
      (packages ?? []).forEach((pkg, index) => {
        addOption(`conversation-gig-${index}`, pkg.name, pkg.fixedPrice);
      });
    }
    return options;
  }, [providerCategory, providerGigs.data, packages]);
  const [form, setForm] = useState({
    title: "",
    scope: "",
    deliverables: "",
    packageId: "category-fixed",
    timeline: "",
    revisions: "",
  });
  // The category price stays selected unless the provider picks one of their gig packages.
  const selectedOption =
    priceOptions.find((pkg) => pkg.id === form.packageId) ?? priceOptions[0] ?? null;
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const submit = async () => {
    if (creating) return;
    setError(null);
    setCreating(true);
    try {
      const deliverables = form.deliverables
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      if (form.title.trim().length < 5) throw new Error("Title must be at least 5 characters.");
      if (form.scope.trim().length < 20) throw new Error("Scope must be at least 20 characters.");
      if (deliverables.length === 0) throw new Error("Add at least one deliverable.");
      if (!selectedOption) throw new Error("Select a package price.");
      const timelineDays = parseInt(form.timeline, 10);
      if (!Number.isFinite(timelineDays) || timelineDays < 1) throw new Error("Timeline must be at least 1 day.");
      const revisions = parseInt(form.revisions, 10);
      if (!Number.isFinite(revisions) || revisions < 0) throw new Error("Revisions must be 0 or more.");
      const res = await api<{ message: ExpressMessage }>(`/api/conversations/${conversationId}/agreement`, {
        method: "POST",
        body: JSON.stringify({
          title: form.title.trim(),
          scope: form.scope.trim(),
          deliverables,
          fixedPrice: selectedOption.price,
          timelineDays,
          revisions,
        }),
      });
      onCreated(res.message);
      onClose();
    } catch (err) {
      setError(asError(err, "Could not create the agreement.").message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
      <div className="flex max-h-[calc(100vh-1.5rem)] w-full max-w-[560px] flex-col overflow-hidden rounded-[16px] border border-zinc-200 bg-white sm:max-h-[calc(100vh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3.5 sm:p-5">
          <div className="text-[14px] font-semibold sm:text-[15px]">Create Final Agreement</div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          <div>
            <label className="text-[11px] font-medium">Title</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Marketing site redesign" className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-3 text-[13px]" />
          </div>
          <div>
            <label className="text-[11px] font-medium">Scope</label>
            <textarea value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} placeholder="What is included, how it will be built, and what is out of scope." className="mt-1 h-16 w-full rounded-[8px] border border-zinc-200 px-3 py-2 text-[13px]" />
          </div>
          <div>
            <label className="text-[11px] font-medium">Deliverables</label>
            <input value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} placeholder="Comma separated, e.g. Source code, Figma file" className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-3 text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {/* Phones: price takes the full row, timeline and revisions stay side by side. */}
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] font-medium">Package Price (INR)</label>
              <select value={selectedOption?.id ?? ""} onChange={(e) => setForm({ ...form, packageId: e.target.value })} className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-2 text-[13px]">
                {priceOptions.length === 0 ? <option value="">Select package</option> : null}
                {priceOptions.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.label} • {formatInr(pkg.price)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium">Timeline (days)</label>
              <input value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })} inputMode="numeric" placeholder="e.g. 7" className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-3 text-[13px]" />
            </div>
            <div>
              <label className="text-[11px] font-medium">Revisions</label>
              <input value={form.revisions} onChange={(e) => setForm({ ...form, revisions: e.target.value })} inputMode="numeric" placeholder="e.g. 2" className="mt-1 h-9 w-full rounded-[8px] border border-zinc-200 px-3 text-[13px]" />
            </div>
          </div>
          <div className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-3 text-[11px] text-zinc-600">
            Fixed cost only. 10% platform fee + 18% GST on fee after success.
          </div>
        </div>
        <div className="shrink-0 border-t border-zinc-200 bg-white p-3 sm:p-4">
          {error ? <p className="mb-2 text-[12px] text-red-600" role="alert">{error}</p> : null}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-10 flex-1 rounded-[8px] border border-zinc-200 text-[13px]">
              Cancel
            </button>
            <button type="button" onClick={() => void submit()} disabled={creating} className="h-10 flex-1 rounded-[8px] text-[13px] font-medium text-white disabled:opacity-60" style={{ background: accent }}>
              {creating ? "Sending…" : "Send Agreement"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function upsertMessage(list: ExpressMessage[], incoming: ExpressMessage) {
  const next = list.filter((item) => item.id !== incoming.id);
  next.push(incoming);
  next.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
  return next;
}

export default function ConversationDetailPage({ id }: { id: string }) {
  const { formatMoney } = useLocale();
  const spa = useSpaNav();
  const session = useSession();
  const accent = session?.user.role === "provider" ? "#16A34A" : "#2563EB";
  const isProvider = session?.user.role === "provider";
  const isCustomer = session?.user.role === "customer";
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  useUnsavedChangesGroup("message-composer", draft.trim().length > 0 || pendingFile !== null, () => {
    setDraft("");
    setPendingFile(null);
  });
  const [showProposal, setShowProposal] = useState(false);
  // At `lg` and up the project-details column collapses to a right rail; below that it is a sheet.
  const belowLg = useIsBelowLg();
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const detailsVisible = belowLg ? detailsSheetOpen : detailsOpen;
  const closeDetails = () => {
    if (belowLg) setDetailsSheetOpen(false);
    else setDetailsOpen(false);
  };
  // Recent conversations collapse to an avatar rail from `md` up.
  const [inboxOpen, setInboxOpen] = useState(true);
  // Mobile overflow menu for agreement actions (chapter switcher + create agreement).
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [moreOpen]);
  const [socketMessages, setSocketMessages] = useState<ExpressMessage[]>([]);
  const [sendError, setSendError] = useState<Error | null>(null);
  const [composerLocked, setComposerLocked] = useState(false);
  const [restrictionNotice, setRestrictionNotice] = useState<RestrictionNotice | null>(null);
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [inboxQuery, setInboxQuery] = useState("");
  const selectedId = isObjectId(id) ? id : "";

  const inbox = useInbox(session?.user.id);
  const conversations = inbox.data?.conversations ?? EMPTY_CONVERSATIONS;
  const visibleConversations = useMemo(() => {
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((item) => {
      const peer = otherParticipant(item, session?.user.id);
      const hay = `${peer?.name ?? ""} ${item.lastMessage ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, inboxQuery, session?.user.id]);
  const totalUnread = conversations.reduce((sum, item) => sum + unreadFor(item, session?.user.id), 0);
  const conv = conversations.find((item) => item.id === selectedId) ?? null;
  const other = otherParticipant(conv, session?.user.id);
  const gigQuery = useAsync<{ gig: ExpressGig | null }>(
    () => (conv?.gigId ? api<{ gig: ExpressGig }>(`/api/gigs/${conv.gigId}`) : Promise.resolve({ gig: null })),
    [conv?.gigId],
  );
  const gigCategory = gigQuery.data?.gig?.category ?? null;
  const gigPackages = gigQuery.data?.gig?.packages;
  const queryRole = isProvider ? "provider" : "customer";
  const projectsEnabled = Boolean(selectedId);
  // Defer projects until a thread is open; do not refetch on thread switches.
  const projects = useAsync<{ projects: ExpressProject[] }>(
    () =>
      projectsEnabled
        ? api(`/api/projects?role=${queryRole}`)
        : Promise.resolve({ projects: [] }),
    [queryRole, projectsEnabled],
  );

  const fundEscrow = async () => {
    if (!project || acting) return;
    setActing("fund");
    setSendError(null);
    setPaymentMessage("");
    try {
      const result = await fundProjectEscrow(project.id);
      setPaymentMessage(result.message);
      if (result.state === "funded") void projects.reload();
    } catch (err) {
      setSendError(asError(err, "Payment could not be started."));
    } finally {
      setActing(null);
    }
  };

  const confirmPayment = async () => {
    if (!project || acting) return;
    setActing("confirm");
    setSendError(null);
    try {
      const result = await confirmProjectPayment(project.id);
      setPaymentMessage(result.message);
      if (result.state === "funded") void projects.reload();
    } catch (err) {
      setSendError(asError(err, "Payment status could not be confirmed."));
    } finally {
      setActing(null);
    }
  };

  const [selectedChapter, setSelectedChapter] = useState<string | "current">("current");
  const selectedChapterRef = useRef<string | "current">("current");


  const [chapterMessages, setChapterMessages] = useState<ExpressMessage[]>([]);
  const [chapterLoading, setChapterLoading] = useState(false);
  const [chapterError, setChapterError] = useState<Error | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasNewInCurrent, setHasNewInCurrent] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const agreementsQuery = useAsync<ExpressAgreementsResponse>(
    () =>
      selectedId
        ? api<ExpressAgreementsResponse>(`/api/conversations/${selectedId}/agreements`)
        : Promise.resolve({ success: true, agreements: [], canCreateAgreement: true }),
    [selectedId],
  );
  const agreements = useMemo(
  () => agreementsQuery.data?.agreements ?? [],
  [agreementsQuery.data?.agreements]
);
  // Project details only mean something once this chat has an agreement to describe.
  const hasAgreement = agreements.length > 0;
  const canCreateAgreement = agreementsQuery.data?.canCreateAgreement ?? true;
  // Chapters that already have archived history, newest first (same order as the desktop dropdown).
  const pastChapters = useMemo(() => {
    const list = agreementsQuery.data?.agreements ?? [];
    return list
      .filter((item) => item.hasChapter || item.status === "completed")
      .sort((a, b) => b.agreementNumber - a.agreementNumber);
  }, [agreementsQuery.data]);

  const activeApprovedAgreement = useMemo(() => {
    return agreements.find((a) => a.status === "approved") ?? null;
  }, [agreements]);

  const viewingAgreement = useMemo(() => {
    if (selectedChapter === "current") return null;
    return agreements.find((a) => a.id === selectedChapter) ?? null;
  }, [agreements, selectedChapter]);

  
const project = (() => {
  const allProjects = projects.data?.projects ?? [];

  if (selectedChapter !== "current") {
    return (
      allProjects.find(
        (item) =>
          item.agreementId === selectedChapter ||
          (viewingAgreement?.projectId &&
            item.id === viewingAgreement.projectId)
      ) ?? null
    );
  }

  if (activeApprovedAgreement) {
    return (
      allProjects.find(
        (item) =>
          item.agreementId === activeApprovedAgreement.id ||
          (activeApprovedAgreement.projectId &&
            item.id === activeApprovedAgreement.projectId) ||
          (item.conversationId === selectedId &&
            item.status !== "completed" &&
            item.status !== "cancelled")
      ) ?? null
    );
  }

  return null;
})();


  const isAgreementPaid = useMemo(() => {
    if (!project) return false;
    return (
      project.escrow?.status === "locked" ||
      project.escrow?.status === "funded" ||
      project.escrow?.status === "released" ||
      project.status === "in_progress" ||
      project.status === "delivered"
    );
  }, [project]);

const loadChapter = async (chap: string | "current") => {
    if (!selectedId) return;
    setChapterLoading(true);
    setChapterError(null);
    setSocketMessages([]);
    try {
      const q = chap === "current" ? "?limit=40" : `?agreementId=${chap}&limit=40`;
      const res = await api<ExpressMessagesResponse>(`/api/conversations/${selectedId}/messages${q}`);
      setChapterMessages(res.messages ?? []);
      setHasOlder(Boolean(res.hasOlder));
      setNextCursor(res.nextCursor ?? null);
    } catch (err) {
      setChapterError(asError(err, "Could not load messages."));
    } finally {
      setChapterLoading(false);
    }
  };

 useEffect(() => {
  if (!selectedId) return;

  const timer = setTimeout(() => {
    void loadChapter(selectedChapter);
  }, 0);

  return () => clearTimeout(timer);
}, [selectedId, selectedChapter]);

  const loadOlderMessages = async () => {
    if (!selectedId || !hasOlder || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    try {
      const q =
        selectedChapter === "current"
          ? `?before=${nextCursor}&limit=40`
          : `?agreementId=${selectedChapter}&before=${nextCursor}&limit=40`;
      const res = await api<ExpressMessagesResponse>(`/api/conversations/${selectedId}/messages${q}`);
      const older = res.messages ?? [];
      setChapterMessages((current) => {
        const existingIds = new Set(current.map((m) => m.id));
        const filteredOlder = older.filter((m) => !existingIds.has(m.id));
        return [...filteredOlder, ...current];
      });
      setHasOlder(Boolean(res.hasOlder));
      setNextCursor(res.nextCursor ?? null);
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      console.error("Failed to load older messages", err);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (target.scrollTop < 60 && hasOlder && nextCursor && !loadingOlder) {
      void loadOlderMessages();
    }
  };

  const messages = useMemo(() => {
    if (selectedChapter !== "current") {
      return chapterMessages;
    }
    return socketMessages
      .filter((item) => item.conversationId === selectedId)
      .reduce((acc, item) => upsertMessage(acc, item), chapterMessages);
  }, [chapterMessages, socketMessages, selectedId, selectedChapter]);

  const conversationIds = conversations.map((item) => item.id).join(",");
  const reloadInbox = inbox.reload;
  const reloadProjects = projects.reload;

  useEffect(() => {
    const socket = connectChatSocket();
    if (!socket) return undefined;
    const ids = conversationIds.split(",").filter(Boolean);
    for (const item of ids) joinConversationRoom(item);
    if (selectedId) joinConversationRoom(selectedId);

    const onMessage = (incoming: ExpressMessage) => {
      if (!incoming?.id) return;
      const openThread = Boolean(selectedId) && incoming.conversationId === selectedId;
      if (openThread) {
        if (selectedChapterRef.current === "current") {
          setSocketMessages((current) => upsertMessage(current, incoming));
        } else {
          setHasNewInCurrent(true);
        }
      }
      // A message landing in the thread on screen is read on arrival: clear its
      // count instead of letting it pile up on the bell until the thread is reopened.
      if (openThread && incoming.senderId !== session?.user.id) {
        void markThreadRead(selectedId, session?.user.id);
      } else {
        reloadInbox();
      }
      if (
        incoming.type === "system_agreement" ||
        incoming.agreement?.status === "approved" ||
        incoming.type === "agreement_done"
      ) {
        reloadProjects();
        void agreementsQuery.reload();
      }
    };
    const onProjectEvent = () => {
      reloadProjects();
      reloadInbox();
      void agreementsQuery.reload();
    };
    const onAgreementCompleted = () => {
      void agreementsQuery.reload();
      reloadProjects();
      reloadInbox();
      if (selectedChapterRef.current === "current") {
        void loadChapter("current");
      }
    };

    socket.on("new_message", onMessage);
    socket.on("agreement_created", onMessage);
    socket.on("agreement_completed", onAgreementCompleted);
    socket.on("escrow_funded", onProjectEvent);
    socket.on("deliverable_submitted", onProjectEvent);
    socket.on("payment_released", onProjectEvent);
    const onSocketError = (payload: { message?: string; accountBlocked?: boolean; accountHeld?: boolean; conversationBlocked?: boolean; code?: string }) => {
      if (!payload?.message) return;
      // The presence ping for an approved provider is rejected on purpose (live profile
      // data needs admin review). That is a dashboard concern, not a chat error, so it must
      // not park a red banner above the thread for the rest of the session.
      if (payload.code === "profile_locked") return;
      setSendError(new Error(payload.message));
      const notice = restrictionNoticeFrom(payload);
      if (notice || isAccountBlock(payload.message)) {
        setComposerLocked(true);
        if (notice) setRestrictionNotice(notice);
      }
    };
    socket.on("error", onSocketError);
    const onConnect = () => {
      for (const item of ids) joinConversationRoom(item);
      if (selectedId) joinConversationRoom(selectedId);
    };
    socket.on("connect", onConnect);
    return () => {
      socket.off("new_message", onMessage);
      socket.off("agreement_created", onMessage);
      socket.off("agreement_completed", onAgreementCompleted);
      socket.off("escrow_funded", onProjectEvent);
      socket.off("deliverable_submitted", onProjectEvent);
      socket.off("payment_released", onProjectEvent);
      socket.off("error", onSocketError);
      socket.off("connect", onConnect);
    };
 }, [conversationIds, selectedId, session?.user.id, reloadInbox, reloadProjects]);

  // Opening a thread reads it: sync the server count and drop the bell entry now
  // instead of waiting for the next socket event or page reload.
  useEffect(() => {
    if (!selectedId || !session?.user.id) return;
    void markThreadRead(selectedId, session.user.id);
  }, [selectedId, session?.user.id, chapterMessages]);

  // Messages that arrived while this tab was in the background are read as soon as
  // the user is back on the open thread.
  useEffect(() => {
    if (!selectedId || !session?.user.id) return undefined;
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void markThreadRead(selectedId, session.user.id);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [selectedId, session?.user.id]);

  useEffect(() => {
    if (selectedChapter === "current") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChapter]);

  const pendingAgreement = useMemo(() => {
    return [...messages].reverse().find((item) => item.type === "system_agreement" && item.agreement?.status === "pending") ?? null;
  }, [messages]);
  const latestAgreement: ExpressAgreement | null =
    pendingAgreement?.agreement ??
    [...messages].reverse().find((item) => item.type === "system_agreement")?.agreement ??
    null;

  const price =
    project?.fixedPrice ??
    latestAgreement?.totalPrice ??
    latestAgreement?.fixedPrice ??
    packagesForCategory(gigCategory ?? "AI Chatbots")[0].price;
  const timeline = `${project?.timelineDays ?? latestAgreement?.timelineDays ?? 7} days`;
  const scope = project?.scope ?? latestAgreement?.scope ?? "Scope appears after the provider sends an agreement.";
  const revisions = project?.revisionsAllowed ?? latestAgreement?.revisions ?? 2;
  const deliverables = (project?.deliverables ?? latestAgreement?.deliverables ?? []).join(", ") || "Listed in the agreement.";
  const fees = feeBreakdown(price);
  const lastDelivery = project?.deliverablesHistory?.[project.deliverablesHistory.length - 1] ?? null;

  const phase = useMemo(() => {
    if (selectedChapter !== "current") {
      if (viewingAgreement?.status === "completed" || project?.status === "completed") return "paid";
      if (project?.status === "delivered") return "delivered";
      return "chat";
    }
    if (pendingAgreement) return "agreement_sent";
    if (activeApprovedAgreement && project) {
      if (project.status === "delivered") return "delivered";
      if (
        project.status === "in_progress" ||
        project.status === "escrow_funded" ||
        project.status === "agreement_pending"
      ) {
        return "in_progress";
      }
    }
    return "chat";
  }, [selectedChapter, viewingAgreement, project, pendingAgreement, activeApprovedAgreement]);

  // A customer sees the provider as "First L."; providers still see the customer's full name.
  const displayName =
    !isProvider && other?.role === "provider"
      ? publicProviderName(other.name)
      : other?.name || "Conversation";
  const displayTitle = isProvider ? "Customer" : "Fixed price expert";
  const displayAvatar = initials(displayName);

  const openConversation = (conversationId: string) => spa.setView("messages", { inboxName: conversationId });

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!selectedId || sending) return;
    if (!pendingFile && !text) return;
    setSending(true);
    setSendError(null);
    try {
      if (pendingFile) {
        validateUploadFile(pendingFile);
        const form = new FormData();
        form.append("type", "file");
        form.append("content", text || pendingFile.name);
        form.append("file", pendingFile);
        const res = await api<{ message: ExpressMessage }>(`/api/conversations/${selectedId}/messages`, {
          method: "POST",
          body: form,
        });
        setSocketMessages((current) => upsertMessage(current, res.message));
        setPendingFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        const socket = connectChatSocket();
        if (socket?.connected) {
          const ack = await new Promise<{
            ok?: boolean;
            message?: ExpressMessage | string;
            accountBlocked?: boolean;
            accountHeld?: boolean;
            conversationBlocked?: boolean;
            code?: string;
          }>((resolve) => {
            socket.emit(
              "send_message",
              { conversationId: selectedId, type: "text", content: text },
              (
                response:
                  | {
                      ok?: boolean;
                      message?: ExpressMessage | string;
                      accountBlocked?: boolean;
                      accountHeld?: boolean;
                      conversationBlocked?: boolean;
                      code?: string;
                    }
                  | undefined,
              ) => {
                resolve(response ?? { ok: false, message: "This message was not sent." });
              },
            );
          });
          if (!ack.ok) {
            const notice = restrictionNoticeFrom(ack);
            if (notice) {
              setComposerLocked(true);
              setRestrictionNotice(notice);
            }
            throw new Error(typeof ack.message === "string" ? ack.message : "This message was not sent.");
          }
          if (ack.message && typeof ack.message === "object") {
            setSocketMessages((current) => upsertMessage(current, ack.message as ExpressMessage));
          }
        } else {
          const res = await api<{ message: ExpressMessage }>(`/api/conversations/${selectedId}/messages`, {
            method: "POST",
            body: JSON.stringify({ type: "text", content: text }),
          });
          setSocketMessages((current) => upsertMessage(current, res.message));
        }
      }
      setDraft("");
      inbox.reload();
    } catch (err) {
      const error = asError(err, "Could not send message.");
      if (locksComposer(err) || isAccountBlock(error.message)) {
        setComposerLocked(true);
        const notice = err instanceof ApiError ? restrictionNoticeFrom(err) : null;
        if (notice) setRestrictionNotice(notice);
      }
      setSendError(error);
    } finally {
      setSending(false);
    }
  };

  const pickAttachment = (file: File | undefined) => {
    if (!file) return;
    try {
      validateUploadFile(file);
      setPendingFile(file);
      setSendError(null);
    } catch (err) {
      setPendingFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSendError(asError(err, "Invalid file."));
    }
  };

  const approveAgreement = async (agreementId: string) => {
    if (acting) return;
    setActing("approve");
    setSendError(null);
    try {
      await api(`/api/conversations/${selectedId}/agreement/${agreementId}/approve`, { method: "POST" });
      await agreementsQuery.reload();
      await loadChapter(selectedChapter);
      projects.reload();
      inbox.reload();
    } catch (err) {
      setSendError(asError(err, "Could not approve agreement."));
    } finally {
      setActing(null);
    }
  };

  const rejectAgreement = async (agreementId: string) => {
    if (acting) return;
    const reason = rejectReason.trim() || "Scope does not match.";
    setActing("reject");
    setSendError(null);
    try {
      await api(`/api/conversations/${selectedId}/agreement/${agreementId}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setRejectReason("");
      await agreementsQuery.reload();
      await loadChapter(selectedChapter);
      inbox.reload();
    } catch (err) {
      setSendError(asError(err, "Could not reject agreement."));
    } finally {
      setActing(null);
    }
  };

  const canMarkDone = isProvider && Boolean(activeApprovedAgreement);

  const markDone = async () => {
    if (!activeApprovedAgreement || acting) return;
    if (project && !isAgreementPaid) {
      setSendError(new Error("Cannot mark as done: Payment has not been completed by customer yet."));
      return;
    }
    setActing("done");
    setSendError(null);
    try {
      await api(
        `/api/conversations/${selectedId}/agreement/${activeApprovedAgreement.id}/complete`,
        { method: "PATCH" },
      );
      setSelectedChapter("current");
      await agreementsQuery.reload();
      await loadChapter("current");
      projects.reload();
      inbox.reload();
    } catch (err) {
      setSendError(asError(err, "Could not mark agreement as done."));
    } finally {
      setActing(null);
    }
  };

  const emitTyping = (isTyping: boolean) => {
    const socket = connectChatSocket();
    if (!socket?.connected || !selectedId) return;
    socket.emit("typing", { conversationId: selectedId, isTyping });
  };

  return (
    <div className="relative flex h-[calc(100vh-56px)] min-h-0 overflow-hidden">
      {/* Recent conversations: full list on all sizes, collapsible to an avatar rail on desktop. */}
      <aside
        aria-label="Recent conversations"
        className={`${
          inboxOpen
            ? selectedId
              ? "hidden md:flex"
              : "flex"
            : selectedId
              ? "hidden"
              : "flex md:hidden"
        } w-full shrink-0 flex-col border-r border-[#E4E5E7] bg-white md:w-[280px]`}
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[#E4E5E7] px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[13px] font-semibold text-[#222325]">Recent conversations</span>
            <span className="shrink-0 rounded-full bg-[#F1F2F4] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#62646A]">
              {conversations.length}
            </span>
            {totalUnread > 0 ? (
              <span className="shrink-0 rounded-full bg-[#14A800] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                {totalUnread} new
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setInboxOpen(false)}
            aria-controls="recent-conversation-list"
            aria-label="Collapse recent conversations"
            title="Collapse recent conversations"
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#95979D] transition-colors hover:bg-zinc-100 hover:text-[#222325] md:flex"
          >
            <PanelLeftClose size={15} />
          </button>
        </div>
        <div className="shrink-0 border-b border-[#E4E5E7] px-3 py-2">
          <label className="sr-only" htmlFor="inbox-search">
            Search conversations
          </label>
          <input
            id="inbox-search"
            value={inboxQuery}
            onChange={(e) => setInboxQuery(e.target.value)}
            placeholder="Search conversations"
            className="h-8 w-full rounded-[6px] border border-[#E4E5E7] bg-[#F5F5F5] px-2.5 text-[12px] outline-none transition-colors focus:border-[#222325] focus:bg-white"
          />
        </div>
        <div id="recent-conversation-list" className="min-h-0 flex-1 overflow-y-auto">
          {inbox.error ? <ErrorNote error={inbox.error} className="m-3" /> : null}
          {inbox.loading && conversations.length === 0 ? <p className="p-3 text-[12px] text-zinc-500">Loading chats…</p> : null}
          {!inbox.loading && conversations.length === 0 ? <p className="p-3 text-[12px] text-zinc-500">No conversations yet.</p> : null}
          {!inbox.loading && conversations.length > 0 && visibleConversations.length === 0 ? (
            <p className="p-3 text-[12px] text-zinc-500">No conversations match “{inboxQuery.trim()}”.</p>
          ) : null}
          {visibleConversations.map((item) => {
            const peer = otherParticipant(item, session?.user.id);
            const peerName =
              !isProvider && peer?.role === "provider"
                ? publicProviderName(peer.name)
                : peer?.name || "ShareWork";
            const active = selectedId === item.id;
            const unread = unreadFor(item, session?.user.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openConversation(item.id)}
                aria-current={active ? "true" : undefined}
                className={`relative flex w-full gap-2.5 border-b border-[#EFF0F2] p-3 text-left transition-colors ${
                  active ? "bg-[#F5F7F9]" : "hover:bg-[#F7F8F9]"
                }`}
              >
                {active ? (
                  <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px]" style={{ background: accent }} />
                ) : null}
                <div className="relative shrink-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#222325] text-[11px] font-bold text-white">
                    {initials(peerName)}
                  </div>
                  {peer?.isOnline && <div className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#14A800]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-[13px] ${unread > 0 ? "font-semibold text-[#222325]" : "font-medium text-[#35383D]"}`}>
                      {peerName}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-[#95979D]">
                      {item.lastMessageAt ? formatDateTime(item.lastMessageAt) : ""}
                    </span>
                  </div>
                  <p className={`mt-0.5 truncate text-[11px] ${unread > 0 ? "text-[#3B3E44]" : "text-[#62646A]"}`}>
                    {item.lastMessage || "No messages yet"}
                  </p>
                </div>
                {unread > 0 && (
                  <span className="mt-1 h-fit shrink-0 rounded-full bg-[#14A800] px-1.5 text-[10px] font-bold text-white">{unread}</span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {!inboxOpen ? (
        <aside
          aria-label="Collapsed recent conversations"
          className="hidden w-[58px] shrink-0 flex-col items-center gap-1 border-r border-[#E4E5E7] bg-white py-2 md:flex"
        >
          <DetailsRailButton label="Expand recent conversations" onClick={() => setInboxOpen(true)}>
            <PanelLeftOpen size={16} />
          </DetailsRailButton>
          <div className="my-1 h-px w-6 bg-[#E4E5E7]" />
          <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto px-1 py-1">
            {conversations.slice(0, 12).map((item) => {
              const peer = otherParticipant(item, session?.user.id);
              const peerName =
                !isProvider && peer?.role === "provider"
                  ? publicProviderName(peer.name)
                  : peer?.name || "ShareWork";
              const active = selectedId === item.id;
              const unread = unreadFor(item, session?.user.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openConversation(item.id)}
                  title={peerName}
                  aria-label={`Open conversation with ${peerName}`}
                  aria-current={active ? "true" : undefined}
                  style={active ? { outline: `2px solid ${accent}`, outlineOffset: "2px" } : undefined}
                  className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors ${
                    active ? "bg-[#222325] text-white" : "bg-[#EEF0F2] text-[#4B4F56] hover:bg-[#E2E5E8]"
                  }`}
                >
                  {initials(peerName)}
                  {peer?.isOnline && !unread ? (
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#14A800]" />
                  ) : null}
                  {unread > 0 ? (
                    <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-[#14A800] px-1 text-center text-[9px] font-bold leading-4 text-white">
                      {unread}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="mt-auto pb-1">
            <DetailsRailButton label="Expand recent conversations" onClick={() => setInboxOpen(true)}>
              <PanelLeftOpen size={16} />
            </DetailsRailButton>
          </div>
        </aside>
      ) : null}

      <div className={`${selectedId ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col bg-[#FCFCFC]`}>
        {!selectedId ? (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] text-[#62646A]">
            Select a conversation
          </div>
        ) : selectedId && chapterError && chapterMessages.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] text-[#62646A]">
            This conversation is unavailable.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-[#E4E5E7] bg-white px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => spa.setView("messages", { inboxName: "" })}
                  aria-label="Back to conversations"
                  title="Back to conversations"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4B4F56] transition-colors hover:bg-zinc-100 md:hidden"
                >
                  <ArrowLeft size={17} />
                </button>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222325] text-[10px] font-bold text-white">{displayAvatar}</div>
                <div>
                  <p className="text-[13px] font-semibold">{displayName}</p>
                  <p className="text-[11px] text-zinc-500">{displayTitle}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <div className="hidden lg:block">
                  <AgreementsDropdown
                    agreements={agreements}
                    selectedChapter={selectedChapter}
                    onSelectChapter={(chap) => {
                      setSelectedChapter(chap);
                      if (chap === "current") setHasNewInCurrent(false);
                    }}
                    hasNewInCurrent={hasNewInCurrent}
                  />
                </div>
                {isProvider && canMarkDone && (
                  <button
                    type="button"
                    disabled={acting !== null || !isAgreementPaid}
                    onClick={() => void markDone()}
                    title={
                      !isAgreementPaid
                        ? "Waiting for customer payment before this agreement can be marked as done"
                        : undefined
                    }
                    className={`h-8 rounded-[8px] px-3 text-[11px] font-medium transition-colors ${
                      isAgreementPaid
                        ? "border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-zinc-200 bg-zinc-100 text-zinc-400 cursor-not-allowed"
                    }`}
                  >
                    {acting === "done"
                      ? "Completing…"
                      : isAgreementPaid
                        ? "Mark as Done"
                        : "Mark as Done (Awaiting Payment)"}
                  </button>
                )}
                {isProvider && canCreateAgreement && !pendingAgreement && selectedChapter === "current" && (
                  <button
                    type="button"
                    onClick={() => setShowProposal(true)}
                    className="hidden h-8 rounded-[8px] border border-zinc-200 bg-white px-3 text-[11px] font-medium hover:bg-zinc-50 transition-colors lg:inline-flex lg:items-center"
                  >
                    Create Agreement
                  </button>
                )}
                {/* Below `lg` the chapter switcher, "Project details" and "Create agreement" live in this menu. */}
                <div ref={moreMenuRef} className="relative lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMoreOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={moreOpen}
                    aria-label="More conversation actions"
                    title="More"
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                      moreOpen ? "bg-zinc-100 text-[#222325]" : "text-[#4B4F56] hover:bg-zinc-100"
                    }`}
                  >
                    <MoreVertical size={17} />
                  </button>
                  {moreOpen ? (
                    <div
                      role="menu"
                      aria-label="Agreement actions"
                      className="absolute end-0 top-full z-40 mt-1.5 w-[min(84vw,252px)] overflow-hidden rounded-[10px] border border-[#E4E5E7] bg-white py-1 shadow-[0_14px_36px_rgba(16,20,26,0.16)]"
                    >
                      {isProvider && canCreateAgreement && !pendingAgreement && selectedChapter === "current" ? (
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setShowProposal(true);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-[12.5px] font-medium text-[#222325] transition-colors hover:bg-[#F6F7F8]"
                        >
                          <FilePlus2 size={14} className="shrink-0 text-[#62646A]" aria-hidden="true" />
                          Create agreement
                        </button>
                      ) : null}
                      {hasAgreement ? (
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setDetailsSheetOpen(true);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-[12.5px] font-medium text-[#222325] transition-colors hover:bg-[#F6F7F8]"
                        >
                          <FileText size={14} className="shrink-0 text-[#62646A]" aria-hidden="true" />
                          Project details
                        </button>
                      ) : null}
                      <div className="my-1 h-px bg-[#EFF0F2]" />
                      <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9B9EA3]">
                        Agreement
                      </div>
                      <button
                        role="menuitemradio"
                        aria-checked={selectedChapter === "current"}
                        type="button"
                        onClick={() => {
                          setSelectedChapter("current");
                          setHasNewInCurrent(false);
                          setMoreOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-[12.5px] transition-colors ${
                          selectedChapter === "current"
                            ? "bg-[#F2F4F6] font-semibold text-[#222325]"
                            : "text-[#3B3E44] hover:bg-[#F6F7F8]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#14A800]" />
                          <span className="truncate">Current</span>
                        </span>
                        {selectedChapter === "current" ? (
                          <Check size={13} className="shrink-0 text-[#222325]" />
                        ) : hasNewInCurrent ? (
                          <span className="shrink-0 rounded-full bg-[#2563EB] px-1.5 py-0.5 text-[9px] font-bold text-white">New</span>
                        ) : null}
                      </button>
                      {pastChapters.length === 0 ? (
                        <p className="px-3 py-2 text-[11px] italic text-[#9B9EA3]">No completed agreements yet</p>
                      ) : (
                        pastChapters.map((item) => {
                          const active = selectedChapter === item.id;
                          return (
                            <button
                              key={item.id}
                              role="menuitemradio"
                              aria-checked={active}
                              type="button"
                              onClick={() => {
                                setSelectedChapter(item.id);
                                setMoreOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-[12.5px] transition-colors ${
                                active
                                  ? "bg-[#FBF3E2] font-semibold text-[#7C5A10]"
                                  : "text-[#3B3E44] hover:bg-[#F6F7F8]"
                              }`}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">Agreement {item.agreementNumber} · Done</span>
                                {item.title ? (
                                  <span className="block truncate text-[10px] font-normal text-[#9B9EA3]">{item.title}</span>
                                ) : null}
                              </span>
                              {active ? <Check size={13} className="shrink-0" /> : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-amber-200 bg-[#FEF3C7] px-4 py-2 text-[11px] text-amber-900">
              Contact sharing is not allowed on ShareWork. Phone numbers, email, UPI, contact links, and off-platform payment requests stay blocked. Payments must stay on ShareWork.
            </div>
            {restrictionNotice === "permanent" ? (
              <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-[12px] text-red-800">
                Your account is permanently blocked after a chat safety review. Contact support@thesharework.com.
              </div>
            ) : restrictionNotice === "hold" ? (
              <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[12px] text-amber-950">
                Your account is temporarily restricted while this chat is reviewed. This is not a final decision. Contact support@thesharework.com. Ending the hold does not reopen this conversation.
              </div>
            ) : conv?.isBlocked || composerLocked || restrictionNotice === "conversation" ? (
              <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-[12px] text-red-800">
                This conversation is suspended. Removing an account hold does not reopen the chat.
              </div>
            ) : null}

            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 space-y-3 overflow-auto p-4"
            >
              {selectedChapter !== "current" && (
                <div className="sticky top-0 z-10 flex items-center justify-between rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 shadow-sm">
                  <span>
                    Viewing <strong>Agreement {viewingAgreement?.agreementNumber ? `#${viewingAgreement.agreementNumber}` : ""}</strong> (read-only)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedChapter("current")}
                    className="font-medium text-amber-950 underline hover:text-black"
                  >
                    Back to Current Chat
                  </button>
                </div>
              )}

              {loadingOlder && (
                <div className="flex justify-center py-1">
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-[11px] text-zinc-500 shadow-xs">
                    Loading older messages…
                  </span>
                </div>
              )}

              {chapterError ? <ErrorNote error={chapterError} /> : null}
              {sendError ? <ErrorNote error={sendError} /> : null}

              {chapterLoading ? (
                <ChatSkeletonLoader count={5} />
              ) : (
                <>
                  {messages.length === 0 ? (
                    <div className="flex h-40 flex-col items-center justify-center text-center text-zinc-400">
                      <p className="text-[13px] font-medium text-zinc-600">
                        {selectedChapter === "current"
                          ? "No messages yet in this chapter."
                          : "No messages recorded for this agreement."}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {selectedChapter === "current"
                          ? "Send a message to discuss your next project."
                          : "This agreement's chat history is archived."}
                      </p>
                    </div>
                  ) : null}

                  {messages.map((m) => {
                    const own = m.senderId === session?.user.id;

                    if (m.type === "agreement_done") {
                      return (
                        <div key={m.id} className="my-4 flex items-center justify-center">
                          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1 text-[11px] font-medium text-emerald-800 shadow-xs">
                            <span>✓</span>
                            <span>Agreement {m.agreementNumber ?? ""} completed</span>
                          </div>
                        </div>
                      );
                    }

                    if (m.type === "system_agreement") {
                      const agreement = m.agreement;
                      return (
                        <div key={m.id} className="mx-auto max-w-[85%] rounded-[12px] border border-zinc-200 bg-white p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-semibold">
                              Final Agreement {m.agreementNumber ? `#${m.agreementNumber}` : ""} • {agreement?.title}
                            </span>
                            <span
                              className="rounded px-2 py-0.5 text-[10px] text-white"
                              style={{ background: agreement?.status === "approved" || agreement?.status === "completed" ? accent : "#111" }}
                            >
                              {(agreement?.status || "pending").toUpperCase()}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-zinc-500">Price:</span>{" "}
                              {formatMoney(agreement?.totalPrice ?? agreement?.fixedPrice ?? 0)}
                              {agreement?.addonTotal ? (
                                <span className="text-zinc-500"> (incl. {formatMoney(agreement.addonTotal)} add-ons)</span>
                              ) : null}
                            </div>
                            <div>
                              <span className="text-zinc-500">Timeline:</span> {agreement?.timelineDays} days
                            </div>
                            <div className="col-span-2">
                              <span className="text-zinc-500">Scope:</span> {agreement?.scope}
                            </div>
                          </div>
                          {agreement ? (
                            <div id="agreement-addons-panel">
                              <AgreementAddonPanel
                                conversationId={selectedId}
                                agreementId={m.id}
                                onChanged={() => {
                                  void agreementsQuery.reload();
                                  void loadChapter(selectedChapterRef.current);
                                }}
                              />
                            </div>
                          ) : null}
                          {isCustomer && agreement?.status === "pending" && (
                            <div className="mt-3 space-y-2">
                              <input
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder="Reject reason (required to reject)"
                                className="h-8 w-full rounded-[8px] border border-zinc-200 px-2 text-[11px]"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={acting !== null}
                                  onClick={() => void approveAgreement(m.id)}
                                  className="h-8 flex-1 rounded-[8px] text-[11px] font-medium text-white"
                                  style={{ background: accent }}
                                >
                                  {acting === "approve" ? "Approving…" : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  disabled={acting !== null}
                                  onClick={() => void rejectAgreement(m.id)}
                                  className="h-8 flex-1 rounded-[8px] border border-zinc-200 text-[11px]"
                                >
                                  {acting === "reject" ? "Rejecting…" : "Reject"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className={`flex gap-2 ${own ? "justify-end" : "justify-start"}`}>
                        {!own && (
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-[10px] text-white">
                            {displayAvatar}
                          </div>
                        )}
                        <div
                          className={`max-w-[70%] rounded-[12px] px-3 py-2 text-[13px] ${
                            own ? "rounded-tr-[2px] text-white" : "rounded-tl-[2px] border border-zinc-200 bg-white"
                          }`}
                          style={own ? { background: accent } : undefined}
                        >
                          {m.content}
                          {m.file || m.fileUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                void openStoredFile(m.file ?? m.fileUrl ?? "").catch((err) =>
                                  setSendError(asError(err, "Could not open attachment.")),
                                )
                              }
                              className={`mt-2 block text-left text-[12px] underline ${own ? "text-white" : "text-blue-700"}`}
                            >
                              {m.file?.originalName || m.fileName || "Download attachment"}
                            </button>
                          ) : null}
                        </div>
                        {own && (
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white"
                            style={{ background: accent }}
                          >
                            Y
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {phase === "chat" && isProvider && !pendingAgreement && canCreateAgreement && selectedChapter === "current" && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowProposal(true)}
                        className="mt-4 rounded-[8px] bg-zinc-900 px-4 py-2 text-[12px] font-medium text-white hover:bg-zinc-800 transition-colors"
                      >
                        Draft Final Agreement
                      </button>
                    </div>
                  )}

                  {selectedChapter !== "current" && lastDelivery && (phase === "delivered" || phase === "in_progress" || phase === "paid") && (
                    <div className="flex gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-[10px] text-white">P</div>
                      <div className="max-w-[70%] rounded-[12px] rounded-tl-[2px] border border-zinc-200 bg-white px-3 py-2 text-[13px]">
                        <div className="font-medium">Deliverable submitted</div>
                        <div className="mt-1 text-[11px] text-zinc-600">{lastDelivery.message}</div>
                        <div className="mt-2 space-y-1">
                          {(lastDelivery.files ?? []).map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() =>
                                void openStoredFile(file).catch((err) => setSendError(asError(err, "Could not open file.")))
                              }
                              className="block text-left text-[11px] text-blue-700 underline"
                            >
                              {file.originalName || "Download file"}
                            </button>
                          ))}
                        </div>
                        {phase === "delivered" && isCustomer && (
                          <p className="mt-2 text-[11px] text-zinc-500">Open the project to approve, request a revision, or dispute.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedChapter !== "current" && (phase === "paid" || viewingAgreement?.status === "completed") && (
                    <div className="mx-auto max-w-[70%] rounded-[12px] border border-green-200 bg-green-50 p-3 text-center">
                      <div className="text-[13px] font-semibold text-green-800">Delivery approved ✓</div>
                      <div className="mt-1 text-[11px] text-green-700">{formatMoney(price)} work is complete. Payout ships with the payments phase.</div>
                    </div>
                  )}
                </>
              )}
              <div ref={bottomRef} />
            </div>

            {selectedChapter !== "current" ? (
              <div className="flex shrink-0 items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-[12px] text-zinc-600">
                <span>
                  Viewing completed agreement (read-only). New messages cannot be sent in this chapter.
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedChapter("current")}
                  className="rounded-[6px] bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800 transition-colors"
                >
                  Return to Current Chat
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void send(e)} className="flex shrink-0 flex-col gap-2 border-t border-zinc-200 bg-white p-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.zip,application/pdf,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    pickAttachment(e.target.files?.[0]);
                  }}
                />
                {pendingFile ? (
                  <div className="flex items-center justify-between rounded-[8px] border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700">
                    <span className="truncate">{pendingFile.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="ml-2 text-zinc-500 hover:text-zinc-900"
                    >
                      Remove
                    </button>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={sending || composerLocked || Boolean(conv?.isBlocked)}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-zinc-200 hover:bg-zinc-50 disabled:opacity-50"
                    aria-label="Attach file"
                  >
                    <Paperclip size={16} />
                  </button>
                  <input
                    value={draft}
                    disabled={composerLocked || Boolean(conv?.isBlocked)}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      emitTyping(Boolean(e.target.value.trim()));
                    }}
                    placeholder="Type message... (fixed price discussion only)"
                    className="h-9 flex-1 rounded-[8px] border border-zinc-200 px-3 text-[13px] outline-none focus:border-zinc-900"
                  />
                  {pendingAgreement ? (
                    <button
                      type="button"
                      disabled={sending || composerLocked || Boolean(conv?.isBlocked)}
                      onClick={() => {
                        const el = document.getElementById("agreement-addons-panel");
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth", block: "center" });
                          el.classList.add("ring-2", "ring-offset-1");
                          el.style.setProperty("--tw-ring-color", accent);
                          setTimeout(() => {
                            el.classList.remove("ring-2", "ring-offset-1");
                            el.style.removeProperty("--tw-ring-color");
                          }, 1800);
                        }
                      }}
                      className={
                        isProvider
                          ? "flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-zinc-900 bg-zinc-900 px-3 text-[12px] font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                          : "flex h-9 shrink-0 items-center gap-1 rounded-[8px] border border-zinc-200 bg-white px-3 text-[12px] font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                      }
                      aria-label={isProvider ? "Manage add-ons" : "Request add-on"}
                    >
                      {isProvider ? "+ Add-on" : "Request Add-on"}
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={(!draft.trim() && !pendingFile) || sending || composerLocked || Boolean(conv?.isBlocked)}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] text-white disabled:opacity-50"
                    style={{ background: accent }}
                  >
                    <Send size={14} />
                  </button>
                </div>
                {pendingAgreement ? (
                  <p className="text-[10px] text-zinc-500">
                    {isProvider
                      ? "Fixed price discussion only · Add-ons via + Add-on · Customer pays the final total"
                      : "Fixed price discussion only · Request add-ons here · You pay only after provider approves"}
                  </p>
                ) : null}
                {sending && pendingFile ? <p className="text-[11px] text-zinc-500">Uploading attachment…</p> : null}
              </form>
            )}
          </>
        )}
      </div>

      {detailsVisible && hasAgreement ? (
        <>
          {belowLg ? (
            <button
              type="button"
              aria-label="Close project details"
              onClick={() => setDetailsSheetOpen(false)}
              className="absolute inset-0 z-30 cursor-default bg-[#17191D]/25 backdrop-blur-[1px]"
            />
          ) : null}
        <aside
          id="project-details-panel"
          aria-label="Project details"
          className={
            belowLg
              ? "absolute inset-y-0 end-0 z-40 flex w-full max-w-[360px] flex-col overflow-hidden border-s border-[#E4E5E7] bg-white shadow-[-16px_0_48px_rgba(20,25,30,0.12)]"
              : "hidden w-[300px] shrink-0 flex-col overflow-hidden border-l border-[#E4E5E7] bg-white lg:flex xl:w-[340px]"
          }
        >
          <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[#E4E5E7] px-4">
            <div className="flex items-center gap-2">
              <FileText size={14} className="text-[#858991]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[#222325]">Project details</span>
            </div>
            <button
              type="button"
              onClick={closeDetails}
              title="Close project details"
              aria-label="Close project details"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#95979D] transition-colors hover:bg-zinc-100 hover:text-[#222325]"
            >
              <PanelRightClose size={15} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
          <div id="details-price" className="border-b border-zinc-200 p-4">
            <div className="space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-zinc-500">Fixed Price</span>
                <span className="font-semibold">{formatMoney(price)}</span>
              </div>
              <div id="details-escrow" className="flex justify-between">
                <span className="text-zinc-500">Escrow</span>
                <span className="rounded px-2 py-0.5 text-[10px] text-white" style={{ background: project?.escrow?.status === "locked" || project?.escrow?.status === "released" ? accent : "#aaa" }}>
                  {project?.escrow?.status === "locked" ? "Funded Locked" : project?.escrow?.status === "released" ? "Released" : "Not funded"}
                </span>
              </div>
              <div id="details-timeline" className="flex justify-between">
                <span className="text-zinc-500">Timeline</span>
                <span>{timeline}</span>
              </div>
              <div id="details-revisions" className="flex justify-between">
                <span className="text-zinc-500">Revisions</span>
                <span>{revisions}</span>
              </div>
            </div>
            <div className="mt-3 text-[11px] leading-relaxed text-zinc-600">{scope}</div>
            <div className="mt-4 space-y-2">
              {isProvider && phase === "chat" && canCreateAgreement && selectedChapter === "current" && (
                <button type="button" onClick={() => setShowProposal(true)} className="h-9 w-full rounded-[8px] text-[12px] font-medium text-white" style={{ background: accent }}>
                  Create Final Agreement
                </button>
              )}
              {isCustomer && pendingAgreement && (
                <div className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-2 text-[11px] text-zinc-600">Approve or reject the agreement in the thread. That creates the project.</div>
              )}
              {isCustomer && project?.status === "agreement_pending" && (
                <div className="space-y-2">
                  {paymentMessage ? (
                    <p className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-2 text-[11px] text-zinc-600">{paymentMessage}</p>
                  ) : null}
                  <button type="button" onClick={() => void fundEscrow()} disabled={acting !== null} className="h-9 w-full rounded-[8px] text-[12px] font-medium text-white disabled:opacity-60" style={{ background: accent }}>
                    {acting === "fund" ? "Opening checkout…" : `Fund escrow · ${formatMoney(fees.customerTotal)}`}
                  </button>
                  <button type="button" onClick={() => void confirmPayment()} disabled={acting !== null} className="h-9 w-full rounded-[8px] border border-zinc-200 text-[12px] disabled:opacity-60">
                    {acting === "confirm" ? "Checking…" : "Confirm payment"}
                  </button>
                </div>
              )}
              {project && (
                <button type="button" onClick={() => spa.setView("projects", { projectId: project.id })} className="h-9 w-full rounded-[8px] text-[12px] font-medium text-white" style={{ background: accent }}>
                  Open project
                </button>
              )}
              {phase === "in_progress" && isProvider && <div className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-2 text-[11px] text-zinc-600">Start work on the project page after escrow is locked, then submit the deliverable there.</div>}
              {phase === "in_progress" && isCustomer && <div className="rounded-[8px] border border-zinc-200 bg-zinc-50 p-2 text-[11px] text-zinc-600">Waiting for delivery from provider.</div>}
            </div>
          </div>
          <div id="details-deliverables" className="p-4">
            <div className="text-[12px] font-semibold">Deliverables</div>
            <div className="mt-2 text-[11px] leading-relaxed text-zinc-600">{deliverables}</div>
            <div id="details-fees">
              <FeeBreakdown price={price} role={session?.user.role} />
            </div>
          </div>
          </div>
        </aside>
        </>
      ) : !belowLg && hasAgreement ? (
        <aside className="hidden w-[58px] shrink-0 flex-col items-center gap-1 border-l border-[#E4E5E7] bg-white py-2 lg:flex">
          <DetailsRailButton label="Project details" onClick={() => setDetailsOpen(true)}>
            <FileText size={16} />
          </DetailsRailButton>
        </aside>
      ) : null}

      {showProposal && isProvider && selectedId && (
        <AgreementModal
          conversationId={selectedId}
          category={gigCategory}
          packages={gigPackages}
          onClose={() => setShowProposal(false)}
          onCreated={(message) => {
            setSocketMessages((current) => upsertMessage(current, message));
            inbox.reload();
            void agreementsQuery.reload();
            void loadChapter("current");
          }}
        />
      )}
    </div>
  );
}
