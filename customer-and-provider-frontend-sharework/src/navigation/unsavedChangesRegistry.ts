export type UnsavedGroup = {
  id: string;
  isDirty: () => boolean;
  restore: () => void;
};

const groups = new Map<string, UnsavedGroup>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

export function registerUnsavedGroup(group: UnsavedGroup): () => void {
  groups.set(group.id, group);
  notify();
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    if (groups.get(group.id) === group) groups.delete(group.id);
    notify();
  };
}

export function touchUnsavedChanges() {
  notify();
}

export function hasUnsavedChanges() {
  for (const group of groups.values()) {
    if (group.isDirty()) return true;
  }
  return false;
}

export function restoreUnsavedChanges() {
  const snapshot = [...groups.values()];
  for (const group of snapshot) {
    if (groups.get(group.id) !== group) continue;
    if (!group.isDirty()) continue;
    group.restore();
  }
  notify();
}

export function subscribeUnsavedChanges(listener: () => void): () => void {
  listeners.add(listener);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    listeners.delete(listener);
  };
}

export function resetUnsavedChangesForTests() {
  groups.clear();
  listeners.clear();
}
