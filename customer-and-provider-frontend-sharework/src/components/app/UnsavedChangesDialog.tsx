"use client";

import { useEffect, useRef } from "react";

export function UnsavedChangesDialog({
  open,
  onStay,
  onDiscard,
}: {
  open: boolean;
  onStay: () => void;
  onDiscard: () => void;
}) {
  const stayRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    stayRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onStay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onStay]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#0e0e0f]/60 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-title"
        className="w-full max-w-md rounded-[12px] border border-[#E4E5E7] bg-white p-5 shadow-[0_20px_80px_rgba(0,0,0,0.28)]"
      >
        <h2 id="unsaved-changes-title" className="text-[16px] font-semibold text-[#222325]">
          Unsaved changes
        </h2>
        <p className="mt-2 text-[13px] text-[#62646A]">
          This page has edits that are not saved yet. Stay to keep them, or discard them and continue.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={stayRef}
            type="button"
            onClick={onStay}
            className="h-9 rounded-[8px] border border-zinc-200 px-3 text-[13px] font-medium text-[#222325]"
          >
            Stay on this page
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="h-9 rounded-[8px] bg-[#222325] px-3 text-[13px] font-medium text-white"
          >
            Discard changes and continue
          </button>
        </div>
      </div>
    </div>
  );
}
