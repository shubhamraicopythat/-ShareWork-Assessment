export type BeforeUnloadLike = {
  preventDefault: () => void;
  returnValue: string;
};

export type BeforeUnloadTarget = {
  addEventListener: (type: "beforeunload", listener: (event: BeforeUnloadLike) => void) => void;
  removeEventListener: (type: "beforeunload", listener: (event: BeforeUnloadLike) => void) => void;
};

export function attachBeforeUnload(target: BeforeUnloadTarget, isDirty: () => boolean) {
  const onBeforeUnload = (event: BeforeUnloadLike) => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = "";
  };
  target.addEventListener("beforeunload", onBeforeUnload);
  return () => target.removeEventListener("beforeunload", onBeforeUnload);
}

export function createBeforeUnloadBinding(target: BeforeUnloadTarget, isDirty: () => boolean) {
  let detach: (() => void) | null = null;
  return {
    sync() {
      if (isDirty()) {
        if (!detach) detach = attachBeforeUnload(target, isDirty);
        return;
      }
      if (detach) {
        detach();
        detach = null;
      }
    },
    dispose() {
      if (detach) {
        detach();
        detach = null;
      }
    },
  };
}
