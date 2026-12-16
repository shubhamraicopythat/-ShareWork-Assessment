"use client";

import { useEffect, useRef } from "react";
import { registerUnsavedGroup, touchUnsavedChanges } from "@/navigation/unsavedChangesRegistry";

export function useUnsavedChangesGroup(id: string, dirty: boolean, restore: () => void) {
  const dirtyRef = useRef(dirty);
  const restoreRef = useRef(restore);

  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    return registerUnsavedGroup({
      id,
      isDirty: () => dirtyRef.current,
      restore: () => {
        dirtyRef.current = false;
        restoreRef.current();
      },
    });
  }, [id]);

  useEffect(() => {
    dirtyRef.current = dirty;
    touchUnsavedChanges();
  }, [dirty]);
}
