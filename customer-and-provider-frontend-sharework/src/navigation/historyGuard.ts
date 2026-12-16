export const UNSAVED_HISTORY_MARK = "sw-unsaved-guard";

export type HistoryLike = {
  readonly state: unknown;
  pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
  back: () => void;
  forward: () => void;
};

export type LocationLike = { href: string };

export type HistoryPrompt = {
  destination: string | null;
  token: number;
};

function isMark(state: unknown) {
  return Boolean(
    state &&
      typeof state === "object" &&
      "swUnsavedGuard" in state &&
      (state as { swUnsavedGuard?: unknown }).swUnsavedGuard === UNSAVED_HISTORY_MARK,
  );
}

/**
 * SpaNav stores the screen in React state and pinHomeUrl() replaceState's the
 * address to "/". History entries therefore do not name profile, gigs, or
 * availability. This guard can trap a same-document Back/Forward and put the
 * address back. It cannot resume an in-app view from the history stack.
 * A different-URL pop is followed only after Discard. A same-URL pop stays on
 * the current screen after Discard; the sentinel entry is removed.
 */
export function createHistoryGuard(deps: {
  history: HistoryLike;
  location: LocationLike;
  isDirty: () => boolean;
  onPrompt: (prompt: HistoryPrompt) => boolean;
}) {
  let armed = false;
  let confirming = false;
  let suppressSync = false;
  let stayHref = deps.location.href;
  let pendingDestination: string | null = null;
  let generation = 0;

  function pushStay() {
    deps.history.pushState({ swUnsavedGuard: UNSAVED_HISTORY_MARK }, "", stayHref);
    armed = true;
  }

  function releaseSentinel() {
    if (armed && isMark(deps.history.state)) {
      armed = false;
      deps.history.back();
      return;
    }
    armed = false;
  }

  return {
    sync() {
      if (confirming || suppressSync) return;
      if (deps.isDirty()) {
        if (!armed || !isMark(deps.history.state)) {
          stayHref = deps.location.href;
          pushStay();
        }
        return;
      }
      releaseSentinel();
      stayHref = deps.location.href;
    },
    onPopState() {
      const dest = deps.location.href;
      if (!deps.isDirty()) {
        armed = isMark(deps.history.state);
        stayHref = dest;
        return;
      }
      if (deps.location.href !== stayHref || !isMark(deps.history.state)) pushStay();
      else armed = true;
      if (confirming) return;
      generation += 1;
      pendingDestination = dest === stayHref ? null : dest;
      const opened = deps.onPrompt({ destination: pendingDestination, token: generation });
      if (!opened) {
        generation -= 1;
        pendingDestination = null;
        return;
      }
      confirming = true;
    },
    stay(token: number) {
      if (!confirming || token !== generation) return false;
      confirming = false;
      pendingDestination = null;
      return true;
    },
    discard(token: number, restore: () => void) {
      if (!confirming || token !== generation) return false;
      const dest = pendingDestination;
      confirming = false;
      pendingDestination = null;
      suppressSync = true;
      restore();
      suppressSync = false;
      if (dest && dest !== stayHref) {
        armed = false;
        deps.history.back();
        return true;
      }
      releaseSentinel();
      return true;
    },
    isConfirming: () => confirming,
    pendingDestination: () => pendingDestination,
  };
}
