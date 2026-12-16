"use client";

import AppHome from "./AppHome";
import { useEffect, useRef, useState, type ReactNode, Suspense } from "react";
import dynamic from "next/dynamic";
import { SpaProvider, useSpaNav } from "@/components/app/SpaNav";
import { useSessionState } from "@/components/session/use-session";
import { connectChatSocket, disconnectChatSocket, joinConversationRoom } from "@/lib/socket";
import { fetchInbox, getInboxSnapshot, subscribeInbox } from "@/lib/inbox";
import { getAccessToken } from "@/lib/token";
import {
  clearConversationTarget,
  readConversationTarget,
  rememberConversationTarget,
  resolveConversationEntry,
  type ConversationSession,
} from "@/lib/conversation-link";
import { clearPendingView, readWorkspaceView, readWorkspaceInbox, readWorkspaceProject } from "@/lib/spa-session";
import { clearProviderTarget, readProviderTarget } from "@/lib/provider-link";
import { takeStagedProject } from "@/lib/payments";
import { Spinner } from "@/components/app/ui";
import AuthDialog from "@/components/auth/AuthDialog";
import { fetchAccountProfile } from "@/lib/auth";

const AuthForm = dynamic(() => import("@/components/auth/AuthForm"), {
  loading: () => (
    <div className="flex min-h-[320px] items-center justify-center p-8">
      <Spinner className="h-5 w-5" />
    </div>
  ),
});

const AppShell = dynamic(
  () => import("@/components/app/AppShell").then((m) => m.AppShell),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen items-center justify-center gap-2 bg-white text-[13px] text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading workspace…
      </div>
    ),
  },
);

const BrowsePage = dynamic(() => import("@/components/app/BrowsePage"), {
  loading: () => <ViewFallback label="Loading discover…" />,
});
const ProviderProfilePage = dynamic(() => import("@/components/app/ProviderProfilePage"), {
  loading: () => <ViewFallback label="Loading profile…" />,
});
const ProjectGalleryPage = dynamic(() => import("@/components/app/ProjectGalleryPage"), {
  loading: () => <ViewFallback label="Loading live projects…" />,
});
const ConversationDetailPage = dynamic(() => import("@/components/app/ConversationDetailPage"), {
  loading: () => <ViewFallback label="Loading messages…" />,
});
const ProjectsList = dynamic(() => import("@/components/app/ProjectsList"), {
  loading: () => <ViewFallback label="Loading projects…" />,
});
const ProjectDetailPage = dynamic(() => import("@/components/app/ProjectDetailPage"), {
  loading: () => <ViewFallback label="Loading project…" />,
});
const HourlyHiringView = dynamic(() => import("@/components/app/HourlyHiringView"), {
  loading: () => <ViewFallback label="Loading hourly engagements…" />,
});
const EarningsView = dynamic(
  () => import("@/components/app/EarningsView").then((m) => m.EarningsView),
  { loading: () => <ViewFallback label="Loading earnings…" /> },
);
const AvailabilityView = dynamic(
  () => import("@/components/app/AvailabilityView").then((m) => m.AvailabilityView),
  { loading: () => <ViewFallback label="Loading availability…" /> },
);
const AddonsManager = dynamic(
  () => import("@/components/app/AddonsManager").then((m) => m.AddonsManager),
  { loading: () => <ViewFallback label="Loading add-ons…" /> },
);
const PaymentsView = dynamic(
  () => import("@/components/app/PaymentsView").then((m) => m.PaymentsView),
  { loading: () => <ViewFallback label="Loading payments…" /> },
);
const ProviderDashboard = dynamic(() => import("@/components/app/ProviderDashboard"), {
  loading: () => <ViewFallback label="Loading dashboard…" />,
});
const ProfileForm = dynamic(() => import("@/components/app/ProfileForm"), {
  loading: () => <ViewFallback label="Loading profile…" />,
});
const ProviderOnboarding = dynamic(() => import("@/components/auth/ProviderOnboarding"), {
  loading: () => <ViewFallback label="Loading profile setup…" />,
});

function ViewFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center gap-2 text-[13px] text-zinc-500">
      <Spinner className="h-4 w-4" />
      {label}
    </div>
  );
}

function Landing() { return <AppHome />; }

function AuthModal() {
  const spa = useSpaNav();
  const session = useSessionState();
  // Signing up opens a full page; signing in keeps the compact dialog.
  const [mode, setMode] = useState<"login" | "signup">(spa.authMode);
  const [openedMode, setOpenedMode] = useState(spa.authMode);
  if (openedMode !== spa.authMode) {
    setOpenedMode(spa.authMode);
    setMode(spa.authMode);
  }

  if (!spa.authOpen) return null;

  const dismiss = () => {
    // Closing the form abandons the destination requested before signing in.
    clearPendingView();
    spa.closeAuth();
    if (!session) spa.goLanding();
  };

  // Provider signup and sign-in both open in the compact dialog.
  return (
    <AuthDialog
      label={mode === "signup" ? "Join ShareWork" : "Sign in"}
      variant="modal"
      onClose={dismiss}
    >
      <AuthForm
        key={spa.authRole}
        initialMode={mode}
        initialRole={spa.authRole}
        initialSignupRole={spa.signupRole}
        signInIntent={spa.signInIntent}
        signInSource={spa.signInSource}
        signInEmail={spa.signInEmail}
        layout="modal"
        onModeChange={setMode}
        onSignInHandoff={spa.setSignInIntent}
      />
    </AuthDialog>
  );
}

const CUSTOMER_ONLY_VIEWS = new Set([
  "discover",
  "freelancer",
  "payments",
  "gallery",
]);
const PROVIDER_ONLY_VIEWS = new Set(["dashboard", "gigs", "addons", "earnings", "availability"]);

function ChatSocketGate() {
  const session = useSessionState();

  useEffect(() => {
    if (!session?.user.id || !getAccessToken()) {
      disconnectChatSocket();
      return undefined;
    }
    const socket = connectChatSocket();
    let active = true;
    const joinFromList = (conversations: { id: string }[] | undefined) => {
      for (const item of conversations ?? []) joinConversationRoom(item.id);
    };
    const joinFromCache = () => {
      if (!active) return;
      joinFromList(getInboxSnapshot()?.conversations);
    };
    const ensureRooms = () => {
      joinFromCache();
      if (getInboxSnapshot()) return;
      void fetchInbox(session.user.id)
        .then((res) => {
          if (!active) return;
          joinFromList(res.conversations);
        })
        .catch(() => {
          /* REST chat screens still work if the socket cannot join yet. */
        });
    };
    const unsub = subscribeInbox(joinFromCache);
    const onConnect = () => {
      if (session.user.role === "provider") {
        socket?.emit("update_online_status", { status: "online" });
      }
      ensureRooms();
    };
    ensureRooms();
    socket?.on("connect", onConnect);
    if (socket?.connected && session.user.role === "provider") {
      socket.emit("update_online_status", { status: "online" });
    }
    return () => {
      active = false;
      unsub();
      socket?.off("connect", onConnect);
    };
  }, [session?.user.id, session?.user.role]);

  return null;
}

function sessionKind(session: ReturnType<typeof useSessionState>): ConversationSession {
  if (session === undefined) return "unknown";
  if (!session) return "out";
  if (session.user.role === "provider") return "provider";
  if (session.user.role === "admin") return "admin";
  return "customer";
}

function WorkspaceRestore() {
  const spa = useSpaNav();
  const session = useSessionState();
  const restored = useRef(false);

  useEffect(() => {
    if (session === null && spa.screen === "app") {
      spa.goLanding();
      return;
    }
    if (restored.current) return;
    // A shared profile link wins over the last screen: it is an explicit arrival.
    const sharedProvider = readProviderTarget();
    if (sharedProvider) {
      if (session === undefined) return;
      restored.current = true;
      clearProviderTarget();
      if (session) {
        spa.setView("freelancer", { expertName: sharedProvider });
        return;
      }
      window.location.replace(`/search?provider=${sharedProvider}`);
      return;
    }
    const entry = resolveConversationEntry({
      search: window.location.search,
      storedId: readConversationTarget(),
      session: sessionKind(session),
    });
    if (entry.kind === "wait" || entry.kind === "prompt-login" || entry.kind === "ignore") return;
    const stagedProject = takeStagedProject();
    restored.current = true;
    if (stagedProject && session) {
      spa.setView("projects", { projectId: stagedProject });
      return;
    }
    if (entry.kind === "open") {
      clearConversationTarget();
      spa.setView("messages", { inboxName: entry.conversationId });
      return;
    }
    if (session) {
      const targetView = readWorkspaceView(session.user.role);
      const savedInbox = readWorkspaceInbox();
      const savedProject = readWorkspaceProject();
      if (targetView === "messages" && savedInbox) {
        spa.setView("messages", { inboxName: savedInbox });
      } else if (targetView === "projects" && savedProject) {
        spa.setView("projects", { projectId: savedProject });
      } else {
        spa.goApp(targetView);
      }
    }
  }, [session, spa]);

  return null;
}

function Workspace() {
  const spa = useSpaNav();
  const session = useSessionState();
  const role = session?.user.role;
  const [profileGate, setProfileGate] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [profileAttempt, setProfileAttempt] = useState(0);
  const providerKey = role === "provider" ? session?.user.id ?? "provider" : "";
  const [seenProviderKey, setSeenProviderKey] = useState(providerKey);
  if (seenProviderKey !== providerKey) {
    setSeenProviderKey(providerKey);
    if (role === "provider") setProfileGate("loading");
  }

  useEffect(() => {
    if (role !== "provider") return undefined;
    let active = true;
    fetchAccountProfile()
      .then((profile) => {
        if (active) setProfileGate(profile ? "ready" : "missing");
      })
      .catch(() => {
        if (active) setProfileGate("error");
      });
    return () => {
      active = false;
    };
  }, [role, session?.user.id, profileAttempt]);

  useEffect(() => {
    if (!role || role === "admin") return;
    if (role === "customer" && PROVIDER_ONLY_VIEWS.has(spa.view)) spa.setView("discover");
    if (role === "provider" && CUSTOMER_ONLY_VIEWS.has(spa.view)) spa.setView("dashboard");
  }, [role, spa]);

  let body: ReactNode = null;
  const providerGate = role === "provider" ? profileGate : "ready";
  if (role === "provider" && providerGate === "loading") {
    body = <ViewFallback label="Loading profile setup…" />;
  } else if (role === "provider" && providerGate === "error") {
    body = (
      <div className="p-8 text-[13px] text-zinc-600">
        Profile status could not be loaded.{" "}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => {
            setProfileGate("loading");
            setProfileAttempt((value) => value + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  } else if (role === "provider" && providerGate === "missing") {
    body = <ProviderOnboarding onComplete={() => setProfileGate("ready")} />;
  } else if (spa.view === "discover") body = <BrowsePage key={`${spa.discoverSearch}|${spa.discoverCategory}`} />;
  else if (spa.view === "gallery") body = <ProjectGalleryPage />;
  else if (spa.view === "freelancer") body = <ProviderProfilePage id={spa.expertName} />;
  else if (spa.view === "messages") body = <ConversationDetailPage id={spa.inboxName} />;
  else if (spa.view === "projects") {
    body = spa.projectId ? (
      <ProjectDetailPage id={spa.projectId} onBack={() => spa.setView("projects")} />
    ) : (
      <ProjectsList role={role === "provider" ? "provider" : "customer"} />
    );
  } else if (spa.view === "payments") body = <PaymentsView />;
  else if (spa.view === "hourly") body = <HourlyHiringView />;
  else if (spa.view === "dashboard") body = <ProviderDashboard tab="overview" />;
  else if (spa.view === "gigs") body = <ProviderDashboard tab="services" />;
  else if (spa.view === "addons") body = <AddonsManager />;
  else if (spa.view === "earnings") body = <EarningsView />;
  else if (spa.view === "availability") body = <AvailabilityView />;
  else if (spa.view === "profile") {
    body = (
      <div className="w-full p-6">
        <ProfileForm />
      </div>
    );
  }

  return (
    <Suspense fallback={<ViewFallback label="Loading workspace…" />}>
      <AppShell>{body}</AppShell>
    </Suspense>
  );
}

function Root() {
  const spa = useSpaNav();
  const session = useSessionState();
  const prompted = useRef(false);

  useEffect(() => {
    if (prompted.current) return;
    const entry = resolveConversationEntry({
      search: window.location.search,
      storedId: readConversationTarget(),
      session: sessionKind(session),
    });
    if (entry.kind === "wait" || entry.kind !== "prompt-login") return;
    rememberConversationTarget(entry.conversationId);
    prompted.current = true;
    spa.goAuth("login");
  }, [session, spa]);

  // Support deep links like /?auth=login and /?auth=signup (used by standalone pages such as /terms, /privacy and /search).
  useEffect(() => {
    if (spa.screen !== "landing") return;
    const params = new URLSearchParams(window.location.search);
    const auth = params.get("auth");
    if (auth !== "login" && auth !== "signup") return;
    const requested = params.get("role");
    const role = requested === "provider" || requested === "customer" ? requested : undefined;
    params.delete("auth");
    params.delete("role");
    const remaining = params.toString();
    window.history.replaceState(null, "", remaining ? `/?${remaining}` : "/");
    spa.goAuth(auth, role);
  }, [spa]);

  if (spa.screen === "landing") return <Landing />;
  if (session === undefined) {
    return (
      <div className="flex h-screen items-center justify-center gap-2 bg-white text-[13px] text-zinc-500">
        <Spinner className="h-5 w-5" />
        Loading workspace…
      </div>
    );
  }
  return <Workspace />;
}

export default function ShareWorkSpa() {
  return (
    <SpaProvider>
      <WorkspaceRestore />
      <ChatSocketGate />
      <Root />
      <AuthModal />
    </SpaProvider>
  );
}
