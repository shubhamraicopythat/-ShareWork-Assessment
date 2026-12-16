"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  persistWorkspaceExtra,
  persistWorkspaceScreen,
  persistWorkspaceView,
  readWorkspaceExpert,
  readWorkspaceInbox,
  readWorkspaceProject,
  readWorkspaceScreen,
  readWorkspaceView,
} from "@/lib/spa-session";
import type { Role } from "@/lib/auth";
import { getAccessToken } from "@/lib/token";
import { conversationIdFromSearch, rememberConversationTarget } from "@/lib/conversation-link";
import { providerIdFromSearch, rememberProviderTarget } from "@/lib/provider-link";
import { createBeforeUnloadBinding } from "@/navigation/beforeUnloadGuard";
import { createHistoryGuard, type HistoryPrompt } from "@/navigation/historyGuard";
import { createNavigationGuard, discardAndContinue } from "@/navigation/navigationGuard";
import { hasUnsavedChanges, restoreUnsavedChanges, subscribeUnsavedChanges } from "@/navigation/unsavedChangesRegistry";
import { UnsavedChangesDialog } from "@/components/app/UnsavedChangesDialog";

const GALLERY_QUERY_KEYS = ["galleryCategory", "galleryLiked", "gallerySearch"] as const;

function pinHomeUrl() {
  if (typeof window === "undefined") return;
  const conversationId = conversationIdFromSearch(window.location.search);
  if (conversationId) rememberConversationTarget(conversationId);

  // The gallery keeps its filters in the URL so a refresh restores the view.
  // Every other query parameter is stripped as before.
  const current = new URLSearchParams(window.location.search);
  const preserved = new URLSearchParams();
  for (const key of GALLERY_QUERY_KEYS) {
    const value = current.get(key);
    if (value) preserved.set(key, value);
  }
  const next = preserved.toString() ? `/?${preserved.toString()}` : "/";

  if (
    window.location.pathname !== "/" ||
    window.location.search !== (preserved.toString() ? `?${preserved.toString()}` : "") ||
    window.location.hash
  ) {
    window.history.replaceState(null, "", next);
  }
}

export type SpaScreen = "landing" | "app";
export type SpaView =
  | "discover"
  | "freelancer"
  | "messages"
  | "projects"
  | "payments"
  | "dashboard"
  | "gigs"
  | "hourly"
  | "addons"
  | "earnings"
  | "availability"
  | "profile"
  | "gallery";

export type SignInIntent = "choose" | "customer" | "provider";
export type SignInSource = "direct" | "wizard";

export interface SpaNav {
  screen: SpaScreen;
  view: SpaView;
  authMode: "login" | "signup";
  authRole: Role;
  authOpen: boolean;
  signInIntent: SignInIntent;
  /** Role chosen by an explicit CTA, so signup can skip the role question. */
  signupRole: "customer" | "provider" | null;
  signInSource: SignInSource;
  expertName: string;
  inboxName: string;
  projectId: string;
  discoverSearch: string;
  discoverCategory: string;
  goLanding: () => void;
  goAuth: (mode?: "login" | "signup", role?: Role) => void;
  signInEmail: string;
  setSignInIntent: (intent: SignInIntent, source?: SignInSource, email?: string) => void;
  closeAuth: () => void;
  goApp: (view?: SpaView) => void;
  goDiscover: (opts?: { search?: string; category?: string }) => void;
  setView: (
    view: SpaView,
    extra?: { expertName?: string; inboxName?: string; projectId?: string; search?: string; category?: string },
  ) => void;
}

const Ctx = createContext<SpaNav | null>(null);

type UnsavedPrompt =
  | { kind: "nav"; run: () => void }
  | ({ kind: "history" } & HistoryPrompt);

export function useSpaNav() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("SpaNav missing");
  return ctx;
}

export function useOptionalSpaNav() {
  return useContext(Ctx);
}

export function SpaProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<SpaScreen>(() => {
    if (typeof window === "undefined") return "landing";
    if (getAccessToken()) {
      const saved = readWorkspaceScreen();
      return saved === "landing" ? "landing" : "app";
    }
    return "landing";
  });
  const [view, setViewState] = useState<SpaView>(() => {
    if (typeof window === "undefined") return "discover";
    return readWorkspaceView();
  });
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [authRole, setAuthRole] = useState<Role>("customer");
  const [authOpen, setAuthOpen] = useState(false);
  const [signInIntent, setSignInIntentState] = useState<SignInIntent>("choose");
  const [signupRole, setSignupRole] = useState<"customer" | "provider" | null>(null);
  const [signInSource, setSignInSourceState] = useState<SignInSource>("direct");
  const [signInEmail, setSignInEmail] = useState("");
  const [expertName, setExpertName] = useState(() => {
    if (typeof window === "undefined") return "";
    return readWorkspaceExpert();
  });
  const [inboxName, setInboxName] = useState(() => {
    if (typeof window === "undefined") return "";
    return readWorkspaceInbox();
  });
  const [projectId, setProjectId] = useState(() => {
    if (typeof window === "undefined") return "";
    return readWorkspaceProject();
  });
  const [discoverSearch, setDiscoverSearch] = useState("");
  const [discoverCategory, setDiscoverCategory] = useState("");
  const [prompt, setPrompt] = useState<UnsavedPrompt | null>(null);
  const promptRef = useRef<UnsavedPrompt | null>(null);
  const historyGuardRef = useRef<ReturnType<typeof createHistoryGuard> | null>(null);
  const requestNav = useCallback((run: () => void) => {
    createNavigationGuard({
      isDirty: hasUnsavedChanges,
      isPromptOpen: () => promptRef.current !== null,
      openPrompt: (nextRun) => {
        const next: UnsavedPrompt = { kind: "nav", run: nextRun };
        promptRef.current = next;
        setPrompt(next);
      },
    })(run);
  }, []);
  useState(() => {
    if (typeof window === "undefined") return null;
    // This route renders before the address bar catches up, so window.location
    // can still describe the page being left. Those leftover query parameters
    // belong to that page (e.g. the public provider profile), not to an arrival
    // here, and treating them as links would bounce the visitor straight back.
    if (window.location.pathname !== "/") return null;
    const conversationId = conversationIdFromSearch(window.location.search);
    if (conversationId) rememberConversationTarget(conversationId);
    const sharedProvider = providerIdFromSearch(window.location.search);
    if (sharedProvider) rememberProviderTarget(sharedProvider);
    return null;
  });

  useEffect(() => {
    pinHomeUrl();
  }, [screen, view]);

  useEffect(() => {
    const guard = createHistoryGuard({
      history: window.history,
      location: window.location,
      isDirty: hasUnsavedChanges,
      onPrompt: (next) => {
        if (promptRef.current) return false;
        const promptNext: UnsavedPrompt = { kind: "history", ...next };
        promptRef.current = promptNext;
        setPrompt(promptNext);
        return true;
      },
    });
    historyGuardRef.current = guard;
    const onPopState = () => guard.onPopState();
    window.addEventListener("popstate", onPopState);
    const unload = createBeforeUnloadBinding(
      {
        addEventListener: (type, listener) => window.addEventListener(type, listener as unknown as EventListener),
        removeEventListener: (type, listener) => window.removeEventListener(type, listener as unknown as EventListener),
      },
      hasUnsavedChanges,
    );
    const sync = () => {
      guard.sync();
      unload.sync();
    };
    sync();
    const unsubscribe = subscribeUnsavedChanges(sync);
    return () => {
      window.removeEventListener("popstate", onPopState);
      unsubscribe();
      unload.dispose();
      historyGuardRef.current = null;
    };
  }, []);

  const stay = useCallback(() => {
    const current = promptRef.current;
    if (!current) return;
    promptRef.current = null;
    setPrompt(null);
    if (current.kind === "history") historyGuardRef.current?.stay(current.token);
  }, []);

  const discard = useCallback(() => {
    const current = promptRef.current;
    if (!current) return;
    promptRef.current = null;
    setPrompt(null);
    if (current.kind === "history") {
      historyGuardRef.current?.discard(current.token, restoreUnsavedChanges);
      return;
    }
    discardAndContinue(restoreUnsavedChanges, current.run);
  }, []);

  const goLanding = useCallback(() => {
    const run = () => {
      setAuthOpen(false);
      setScreen("landing");
      persistWorkspaceScreen("landing");
    };
    if (screen === "landing") run();
    else requestNav(run);
  }, [requestNav, screen]);
  const setSignInIntent = useCallback((intent: SignInIntent, source: SignInSource = "direct", email = "") => {
    setSignInIntentState(intent);
    setSignInSourceState(source);
    setSignInEmail(source === "wizard" ? email : "");
  }, []);
  const goAuth = useCallback((mode: "login" | "signup" = "signup", role?: Role) => {
    const explicit = role === "customer" || role === "provider" ? role : undefined;
    setAuthMode(mode);
    // Only an explicitly requested role pre-selects the signup path.
    setSignupRole(null);
    setSignInSourceState("direct");
    setSignInEmail("");
    if (mode === "login" && explicit) {
      setAuthRole(explicit);
      setSignInIntentState(explicit);
    } else if (mode === "login") {
      setAuthRole("customer");
      setSignInIntentState("choose");
    } else {
      setAuthRole(explicit ?? "customer");
      setSignInIntentState("choose");
      setSignupRole(explicit ?? null);
    }
    setAuthOpen(true);
  }, []);
  const closeAuth = useCallback(() => {
    setAuthOpen(false);
    setSignupRole(null);
    setSignInIntentState("choose");
    setSignInSourceState("direct");
    setSignInEmail("");
  }, []);
  const goApp = useCallback((next?: SpaView) => {
    const run = () => {
      setAuthOpen(false);
      if (next) {
        setViewState(next);
        persistWorkspaceView(next);
      }
      setScreen("app");
      persistWorkspaceScreen("app");
    };
    if (screen === "app" && (next === undefined || next === view)) run();
    else requestNav(run);
  }, [requestNav, screen, view]);
  const goDiscover = useCallback((opts?: { search?: string; category?: string }) => {
    const run = () => {
      setDiscoverSearch(opts?.search ?? "");
      setDiscoverCategory(opts?.category ?? "");
      setViewState("discover");
      persistWorkspaceView("discover");
      persistWorkspaceScreen("app");
      setAuthOpen(false);
      setScreen("app");
    };
    const search = opts?.search ?? "";
    const category = opts?.category ?? "";
    if (screen === "app" && view === "discover" && discoverSearch === search && discoverCategory === category) run();
    else requestNav(run);
  }, [discoverCategory, discoverSearch, requestNav, screen, view]);
  const setView = useCallback(
    (
      next: SpaView,
      extra?: { expertName?: string; inboxName?: string; projectId?: string; search?: string; category?: string },
    ) => {
      const run = () => {
        setViewState(next);
        persistWorkspaceView(next);
        persistWorkspaceScreen("app");
        persistWorkspaceExtra({
          inboxName: extra?.inboxName,
          projectId: next === "projects" ? (extra?.projectId ?? "") : extra?.projectId,
          expertName: extra?.expertName,
        });
        if (extra?.expertName !== undefined) setExpertName(extra.expertName);
        if (extra?.inboxName !== undefined) setInboxName(extra.inboxName);
        if (extra?.search !== undefined) setDiscoverSearch(extra.search);
        if (extra?.category !== undefined) setDiscoverCategory(extra.category);
        if (next === "projects") setProjectId(extra?.projectId ?? "");
        else if (extra?.projectId !== undefined) setProjectId(extra.projectId);
        setScreen("app");
      };
      const extraSame =
        (extra?.expertName === undefined || extra.expertName === expertName) &&
        (extra?.inboxName === undefined || extra.inboxName === inboxName) &&
        (extra?.search === undefined || extra.search === discoverSearch) &&
        (extra?.category === undefined || extra.category === discoverCategory) &&
        (next === "projects" ? (extra?.projectId ?? "") === projectId : extra?.projectId === undefined || extra.projectId === projectId);
      if (screen === "app" && view === next && extraSame) run();
      else requestNav(run);
    },
    [discoverCategory, discoverSearch, expertName, inboxName, projectId, requestNav, screen, view],
  );

  const value = useMemo<SpaNav>(
    () => ({
      screen,
      view,
      authMode,
      authRole,
      authOpen,
      signInIntent,
      signupRole,
      signInSource,
      signInEmail,
      expertName,
      inboxName,
      projectId,
      discoverSearch,
      discoverCategory,
      goLanding,
      goAuth,
      setSignInIntent,
      closeAuth,
      goApp,
      goDiscover,
      setView,
    }),
    [
      screen,
      view,
      authMode,
      authRole,
      authOpen,
      signInIntent,
      signupRole,
      signInSource,
      signInEmail,
      expertName,
      inboxName,
      projectId,
      discoverSearch,
      discoverCategory,
      goLanding,
      goAuth,
      setSignInIntent,
      closeAuth,
      goApp,
      goDiscover,
      setView,
    ],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <UnsavedChangesDialog open={prompt !== null} onStay={stay} onDiscard={discard} />
    </Ctx.Provider>
  );
}
