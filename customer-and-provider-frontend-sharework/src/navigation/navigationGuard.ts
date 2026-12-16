export type NavigationDecision = "proceed" | "prompt" | "ignored";

export function createNavigationGuard(deps: {
  isDirty: () => boolean;
  isPromptOpen: () => boolean;
  openPrompt: (run: () => void) => void;
}) {
  return function requestNavigation(run: () => void): NavigationDecision {
    if (!deps.isDirty()) {
      run();
      return "proceed";
    }
    if (deps.isPromptOpen()) return "ignored";
    deps.openPrompt(run);
    return "prompt";
  };
}

export function discardAndContinue(restore: () => void, run: () => void) {
  restore();
  run();
}
