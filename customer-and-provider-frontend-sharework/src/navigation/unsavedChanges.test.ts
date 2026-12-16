import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createBeforeUnloadBinding, type BeforeUnloadLike } from "./beforeUnloadGuard.js";
import { createHistoryGuard, UNSAVED_HISTORY_MARK, type HistoryPrompt } from "./historyGuard.js";
import { createNavigationGuard, discardAndContinue } from "./navigationGuard.js";
import {
  hasUnsavedChanges,
  registerUnsavedGroup,
  resetUnsavedChangesForTests,
  restoreUnsavedChanges,
  subscribeUnsavedChanges,
  touchUnsavedChanges,
} from "./unsavedChangesRegistry.js";

afterEach(() => {
  resetUnsavedChangesForTests();
});

function createMemoryHistory(urls: string[]) {
  const entries: { href: string; state: { swUnsavedGuard?: string } | null }[] = urls.map((href) => ({ href, state: null }));
  let index = entries.length - 1;
  const location = { href: entries[index].href };
  let onPop = () => {};
  let backCalls = 0;
  let forwardCalls = 0;
  const history = {
    get state() {
      return entries[index].state;
    },
    pushState(state: unknown, _unused: string, url?: string | URL | null) {
      const href = url ? String(url) : entries[index].href;
      const marked = state && typeof state === "object" ? (state as { swUnsavedGuard?: string }) : null;
      entries.splice(index + 1);
      entries.push({ href, state: marked });
      index += 1;
      location.href = href;
    },
    back() {
      backCalls += 1;
      if (index === 0) return;
      index -= 1;
      location.href = entries[index].href;
      onPop();
    },
    forward() {
      forwardCalls += 1;
      if (index >= entries.length - 1) return;
      index += 1;
      location.href = entries[index].href;
      onPop();
    },
  };
  return {
    history,
    location,
    setOnPop(fn: () => void) {
      onPop = fn;
    },
    backCalls: () => backCalls,
    forwardCalls: () => forwardCalls,
    index: () => index,
    markOnTop: () => entries[index].state?.swUnsavedGuard === UNSAVED_HISTORY_MARK,
  };
}

function createUnloadTarget() {
  const listeners: ((event: BeforeUnloadLike) => void)[] = [];
  return {
    target: {
      addEventListener(_type: "beforeunload", listener: (event: BeforeUnloadLike) => void) {
        listeners.push(listener);
      },
      removeEventListener(_type: "beforeunload", listener: (event: BeforeUnloadLike) => void) {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      },
    },
    count: () => listeners.length,
    fire() {
      const event = { prevented: false, returnValue: "keep", preventDefault() { this.prevented = true; } };
      for (const listener of [...listeners]) listener(event);
      return event;
    },
  };
}

describe("unsaved changes registry", () => {
  it("tracks several groups and restores only the dirty ones", () => {
    const restored: string[] = [];
    registerUnsavedGroup({
      id: "profile",
      isDirty: () => true,
      restore: () => restored.push("profile"),
    });
    registerUnsavedGroup({
      id: "availability",
      isDirty: () => false,
      restore: () => restored.push("availability"),
    });
    registerUnsavedGroup({
      id: "gigs",
      isDirty: () => true,
      restore: () => restored.push("gigs"),
    });
    assert.equal(hasUnsavedChanges(), true);
    restoreUnsavedChanges();
    assert.deepEqual(restored, ["profile", "gigs"]);
  });

  it("replaces a duplicate id and ignores the stale unregister", () => {
    let first = 0;
    let second = 0;
    const offFirst = registerUnsavedGroup({
      id: "profile",
      isDirty: () => true,
      restore: () => {
        first += 1;
      },
    });
    const offSecond = registerUnsavedGroup({
      id: "profile",
      isDirty: () => true,
      restore: () => {
        second += 1;
      },
    });
    offFirst();
    restoreUnsavedChanges();
    assert.equal(first, 0);
    assert.equal(second, 1);
    offSecond();
    restoreUnsavedChanges();
    assert.equal(second, 1);
    assert.equal(hasUnsavedChanges(), false);
  });

  it("drops the listener and the group on unregister", () => {
    let notices = 0;
    const offListen = subscribeUnsavedChanges(() => {
      notices += 1;
    });
    const off = registerUnsavedGroup({ id: "draft", isDirty: () => true, restore: () => {} });
    assert.equal(notices, 1);
    off();
    offListen();
    touchUnsavedChanges();
    assert.equal(notices, 2);
    assert.equal(hasUnsavedChanges(), false);
  });
});

describe("in-app navigation", () => {
  it("runs a clean navigation without a dialog", () => {
    let ran = 0;
    const guard = createNavigationGuard({
      isDirty: () => false,
      isPromptOpen: () => false,
      openPrompt: () => {
        throw new Error("clean navigation opened a dialog");
      },
    });
    assert.equal(guard(() => { ran += 1; }), "proceed");
    assert.equal(ran, 1);
  });

  it("stay keeps the pending navigation and discard runs it once", () => {
    let dirty = true;
    let restored = 0;
    let ran = 0;
    let pending: (() => void) | null = null;
    let open = false;
    const guard = createNavigationGuard({
      isDirty: () => dirty,
      isPromptOpen: () => open,
      openPrompt: (run) => {
        pending = run;
        open = true;
      },
    });
    assert.equal(guard(() => { ran += 1; }), "prompt");
    assert.equal(guard(() => { ran += 1; }), "ignored");
    assert.equal(guard(() => { ran += 1; }), "ignored");
    assert.equal(ran, 0);
    open = false;
    pending = null;
    assert.equal(ran, 0);
    dirty = true;
    assert.equal(guard(() => { ran += 1; }), "prompt");
    assert.ok(pending);
    discardAndContinue(() => {
      restored += 1;
      dirty = false;
    }, pending);
    assert.equal(restored, 1);
    assert.equal(ran, 1);
    assert.equal(guard(() => { ran += 1; }), "proceed");
    assert.equal(ran, 2);
  });

  it("keeps the form dirty after a failed save and clears it after a successful save", () => {
    let dirty = false;
    let savedValue = "saved";
    let draft = savedValue;
    registerUnsavedGroup({
      id: "profile",
      isDirty: () => dirty,
      restore: () => {
        draft = savedValue;
        dirty = false;
      },
    });
    draft = "edited";
    dirty = true;
    touchUnsavedChanges();
    const failSave = () => {
      draft = "edited";
      dirty = true;
    };
    failSave();
    assert.equal(dirty, true);
    assert.equal(hasUnsavedChanges(), true);
    const succeedSave = () => {
      savedValue = draft;
      dirty = false;
    };
    succeedSave();
    touchUnsavedChanges();
    assert.equal(hasUnsavedChanges(), false);
    assert.equal(draft, "edited");
  });
});

describe("history", () => {
  function setup(urls: string[], dirtyAtStart: boolean) {
    const memory = createMemoryHistory(urls);
    const prompts: HistoryPrompt[] = [];
    let dirty = dirtyAtStart;
    const guard = createHistoryGuard({
      history: memory.history,
      location: memory.location,
      isDirty: () => dirty,
      onPrompt: (prompt) => {
        prompts.push(prompt);
        return true;
      },
    });
    memory.setOnPop(() => guard.onPopState());
    return {
      memory,
      guard,
      prompts,
      setDirty(next: boolean) {
        dirty = next;
        guard.sync();
      },
      restore() {
        dirty = false;
      },
    };
  }

  it("traps Back on the same URL, stay keeps the screen, discard restores without leaving", () => {
    const harness = setup(["https://share.test/elsewhere", "https://share.test/"], false);
    harness.setDirty(true);
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.memory.markOnTop(), true);
    harness.memory.history.back();
    assert.equal(harness.prompts.length, 1);
    assert.equal(harness.prompts[0].destination, null);
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.guard.stay(harness.prompts[0].token), true);
    assert.equal(harness.memory.location.href, "https://share.test/");
    harness.memory.history.back();
    assert.equal(harness.prompts.length, 2);
    const backsBeforeDiscard = harness.memory.backCalls();
    assert.equal(harness.guard.discard(harness.prompts[1].token, harness.restore), true);
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.memory.backCalls() - backsBeforeDiscard, 1);
    assert.equal(harness.memory.index() > 0, true);
  });

  it("follows a different history URL once on discard and stays on the pinned URL otherwise", () => {
    const harness = setup(["https://share.test/elsewhere", "https://share.test/"], true);
    harness.memory.history.back();
    assert.equal(harness.prompts.length, 1);
    assert.equal(harness.prompts[0].destination, "https://share.test/elsewhere");
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.guard.stay(999), false);
    assert.equal(harness.guard.isConfirming(), true);
    assert.equal(harness.guard.stay(harness.prompts[0].token), true);
    assert.equal(harness.memory.location.href, "https://share.test/");
    harness.memory.history.back();
    const backs = harness.memory.backCalls();
    assert.equal(harness.guard.discard(harness.prompts[1].token, harness.restore), true);
    assert.equal(harness.memory.location.href, "https://share.test/elsewhere");
    assert.equal(harness.memory.backCalls() - backs, 1);
    assert.equal(harness.prompts.length, 2);
  });

  it("ignores a rapid second Back or Forward while the dialog is open", () => {
    const harness = setup(["https://share.test/elsewhere", "https://share.test/"], false);
    harness.setDirty(true);
    harness.memory.history.back();
    harness.memory.history.back();
    harness.memory.history.forward();
    assert.equal(harness.prompts.length, 1);
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.guard.stay(harness.prompts[0].token), true);
    harness.memory.history.forward();
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.prompts.length, 1);
  });

  it("removes the sentinel after a successful save and leaves it while a failed save stays dirty", () => {
    const harness = setup(["https://share.test/elsewhere", "https://share.test/"], false);
    harness.setDirty(true);
    assert.equal(harness.memory.markOnTop(), true);
    const backs = harness.memory.backCalls();
    harness.setDirty(true);
    assert.equal(harness.memory.backCalls(), backs);
    harness.setDirty(false);
    assert.equal(harness.memory.markOnTop(), false);
    assert.equal(harness.memory.location.href, "https://share.test/");
    assert.equal(harness.memory.backCalls() - backs, 1);
    harness.setDirty(true);
    harness.setDirty(true);
    assert.equal(harness.memory.location.href, "https://share.test/");
  });
});

describe("refresh and tab close", () => {
  it("registers one beforeunload listener while dirty and removes it when clean", () => {
    let dirty = false;
    const unload = createUnloadTarget();
    const binding = createBeforeUnloadBinding(unload.target, () => dirty);
    binding.sync();
    assert.equal(unload.count(), 0);
    dirty = true;
    binding.sync();
    binding.sync();
    assert.equal(unload.count(), 1);
    const blocked = unload.fire();
    assert.equal(blocked.prevented, true);
    assert.equal(blocked.returnValue, "");
    dirty = false;
    binding.sync();
    assert.equal(unload.count(), 0);
    const allowed = unload.fire();
    assert.equal(allowed.prevented, false);
    binding.dispose();
  });
});
