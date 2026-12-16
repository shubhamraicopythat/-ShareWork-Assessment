import type { Role } from "@/lib/auth";

export type WorkspaceView =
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

const SCREEN_KEY = "sw_workspace_screen";
const VIEW_KEY = "sw_workspace_view";
const INBOX_KEY = "sw_workspace_inbox";
const PROJECT_KEY = "sw_workspace_project";
const EXPERT_KEY = "sw_workspace_expert";
const PENDING_VIEW_KEY = "sw_pending_view";

const CUSTOMER_VIEWS = new Set<WorkspaceView>([
  "discover",
  "hourly",
  "freelancer",
  "messages",
  "projects",
  "payments",
  "profile",
  "gallery",
]);

const PROVIDER_VIEWS = new Set<WorkspaceView>([
  "dashboard",
  "hourly",
  "gigs",
  "addons",
  "messages",
  "projects",
  "earnings",
  "availability",
  "profile",
]);

export function defaultViewForRole(role: Role): WorkspaceView {
  return role === "provider" ? "dashboard" : "discover";
}

export function persistWorkspaceScreen(screen: "landing" | "app") {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SCREEN_KEY, screen);
}

export function readWorkspaceScreen(): "landing" | "app" | null {
  if (typeof window === "undefined") return null;
  const saved = window.localStorage.getItem(SCREEN_KEY);
  return saved === "landing" || saved === "app" ? saved : null;
}

export function persistWorkspaceView(view: WorkspaceView) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VIEW_KEY, view);
}

export function persistWorkspaceExtra(extra?: {
  inboxName?: string;
  projectId?: string;
  expertName?: string;
}) {
  if (typeof window === "undefined") return;
  if (extra?.inboxName !== undefined) {
    if (extra.inboxName) {
      window.localStorage.setItem(INBOX_KEY, extra.inboxName);
      window.sessionStorage.setItem(INBOX_KEY, extra.inboxName);
    } else {
      window.localStorage.removeItem(INBOX_KEY);
      window.sessionStorage.removeItem(INBOX_KEY);
    }
  }
  if (extra?.projectId !== undefined) {
    if (extra.projectId) {
      window.localStorage.setItem(PROJECT_KEY, extra.projectId);
      window.sessionStorage.setItem(PROJECT_KEY, extra.projectId);
    } else {
      window.localStorage.removeItem(PROJECT_KEY);
      window.sessionStorage.removeItem(PROJECT_KEY);
    }
  }
  if (extra?.expertName !== undefined) {
    if (extra.expertName) window.sessionStorage.setItem(EXPERT_KEY, extra.expertName);
    else window.sessionStorage.removeItem(EXPERT_KEY);
  }
}

export function readWorkspaceInbox(): string {
  if (typeof window === "undefined") return "";
  // Prefer sessionStorage (current session), fall back to localStorage (restored after tab close)
  return window.sessionStorage.getItem(INBOX_KEY) ?? window.localStorage.getItem(INBOX_KEY) ?? "";
}

export function readWorkspaceProject(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(PROJECT_KEY) ?? window.localStorage.getItem(PROJECT_KEY) ?? "";
}

export function readWorkspaceExpert(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(EXPERT_KEY) ?? "";
}

/**
 * Remembers where a visitor asked to go (for example the project gallery)
 * before signing in, so the auth form can take them there once authenticated.
 */
export function rememberPendingView(view: WorkspaceView) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(PENDING_VIEW_KEY, view);
}

export function takePendingView(): WorkspaceView | null {
  if (typeof window === "undefined") return null;
  const saved = window.sessionStorage.getItem(PENDING_VIEW_KEY);
  window.sessionStorage.removeItem(PENDING_VIEW_KEY);
  return saved ? (saved as WorkspaceView) : null;
}

export function clearPendingView() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PENDING_VIEW_KEY);
}

export function clearWorkspaceView() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SCREEN_KEY);
  window.localStorage.removeItem(VIEW_KEY);
  window.localStorage.removeItem(INBOX_KEY);
  window.localStorage.removeItem(PROJECT_KEY);
  window.sessionStorage.removeItem(INBOX_KEY);
  window.sessionStorage.removeItem(PROJECT_KEY);
  window.sessionStorage.removeItem(EXPERT_KEY);
  window.sessionStorage.removeItem(PENDING_VIEW_KEY);
}

export function readWorkspaceView(role?: Role): WorkspaceView {
  const fallback = role ? defaultViewForRole(role) : "discover";
  if (typeof window === "undefined") return fallback;
  const saved = window.localStorage.getItem(VIEW_KEY);
  if (!saved) return fallback;
  if (!role) return saved as WorkspaceView;
  const allowed = role === "provider" ? PROVIDER_VIEWS : CUSTOMER_VIEWS;
  return allowed.has(saved as WorkspaceView) ? (saved as WorkspaceView) : fallback;
}
