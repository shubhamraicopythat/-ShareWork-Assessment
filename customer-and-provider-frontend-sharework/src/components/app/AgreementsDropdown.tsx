"use client";

import { useEffect, useRef, useState } from "react";
import type { ExpressAgreementListItem } from "@/lib/express";

interface AgreementsDropdownProps {
  agreements: ExpressAgreementListItem[];
  selectedChapter: string | "current";
  onSelectChapter: (chapter: string | "current") => void;
  hasNewInCurrent?: boolean;
}

export function AgreementsDropdown({
  agreements,
  selectedChapter,
  onSelectChapter,
  hasNewInCurrent = false,
}: AgreementsDropdownProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close when clicking outside
  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const completedAgreements = agreements
    .filter((a) => a.hasChapter || a.status === "completed")
    .sort((a, b) => b.agreementNumber - a.agreementNumber);

  const selectedAgreement =
    selectedChapter !== "current"
      ? agreements.find((a) => a.id === selectedChapter)
      : null;

  const currentLabel =
    selectedChapter === "current"
      ? "Current"
      : selectedAgreement
      ? `Agreement ${selectedAgreement.agreementNumber}`
      : "Current";

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        type="button"
        id="agreements-dropdown-btn"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[11px] font-medium transition-colors ${
          selectedChapter !== "current"
            ? "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
        }`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {/* Responsive icon + text */}
        <svg
          className="h-3.5 w-3.5 shrink-0 text-zinc-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>

        <span className="hidden sm:inline text-zinc-500">Agreements:</span>
        <span className="font-semibold">{currentLabel}</span>

        {/* Indicator if new messages exist in Current while looking at old chapter */}
        {hasNewInCurrent && selectedChapter !== "current" && (
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-600" />
          </span>
        )}

        <svg
          className={`h-3 w-3 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-56 origin-top-right rounded-[10px] border border-zinc-200 bg-white py-1 shadow-lg ring-1 ring-black/5 focus:outline-none">
          {/* Current Chat Option */}
          <button
            type="button"
            onClick={() => {
              onSelectChapter("current");
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between px-3 py-2 text-left text-[12px] transition-colors ${
              selectedChapter === "current"
                ? "bg-zinc-100 font-semibold text-zinc-900"
                : "text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Current</span>
            </div>
            {hasNewInCurrent && selectedChapter !== "current" ? (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                New
              </span>
            ) : selectedChapter === "current" ? (
              <span className="text-[11px] text-zinc-400">Active</span>
            ) : null}
          </button>

          <div className="my-1 border-t border-zinc-100" />

          {/* Past Chapters Header */}
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Past Chapters
          </div>

          {completedAgreements.length === 0 ? (
            <div className="px-3 py-2 text-[11px] text-zinc-400 italic">
              No completed agreements yet
            </div>
          ) : (
            completedAgreements.map((agreement) => {
              const active = selectedChapter === agreement.id;
              return (
                <button
                  key={agreement.id}
                  type="button"
                  onClick={() => {
                    onSelectChapter(agreement.id);
                    setOpen(false);
                  }}
                  className={`flex w-full flex-col px-3 py-2 text-left text-[12px] transition-colors ${
                    active
                      ? "bg-amber-50/70 font-semibold text-amber-900"
                      : "text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate">
                      Agreement {agreement.agreementNumber} · Done
                    </span>
                    {active && (
                      <span className="text-[10px] text-amber-600 font-normal">
                        Viewing
                      </span>
                    )}
                  </div>
                  {agreement.title && (
                    <span className="truncate text-[10px] text-zinc-400">
                      {agreement.title}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
