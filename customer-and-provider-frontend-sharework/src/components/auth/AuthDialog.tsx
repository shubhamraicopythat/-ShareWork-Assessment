"use client";

import { useEffect, type ReactNode } from "react";
import Logo from "@/components/Logo";
import LocaleSwitcher from "@/components/i18n/LocaleSwitcher";

/**
 * Chrome for the sign in / join form. Sign in stays a compact dialog; joining
 * is a full page because the provider form collects the whole profile up front.
 */
export default function AuthDialog({
  label,
  onClose,
  variant = "modal",
  children,
}: {
  label: string;
  onClose: () => void;
  variant?: "modal" | "page";
  children: ReactNode;
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  if (variant === "page") {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="fixed inset-0 z-[100] flex min-h-screen w-full flex-col overflow-y-auto bg-white"
        style={{ fontFamily: "Macan, Work Sans, Inter, sans-serif" }}
      >
        <header className="sticky top-0 z-20 flex h-16 w-full shrink-0 items-center justify-between border-b border-[#E4E5E7] bg-white/95 px-4 backdrop-blur sm:px-8">
          <a href="/" onClick={(event) => { event.preventDefault(); onClose(); }} className="flex items-center">
            <Logo />
          </a>
          <div className="flex items-center gap-3">
            <LocaleSwitcher />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E5E7] bg-[#F5F5F5] text-[#62646A] transition hover:bg-[#EFEFEF] hover:text-[#222325]"
            >
              ✕
            </button>
          </div>
        </header>
        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</div>
        <footer className="mx-auto w-full max-w-3xl px-4 pb-8 text-[11px] text-zinc-500 sm:px-6">
          Payments are escrow protected. You can change your profile details any time after joining.
        </footer>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0e0e0f]/60 p-4 backdrop-blur-[8px]"
      style={{ fontFamily: "Macan, Work Sans, Inter, sans-serif" }}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0" />
      <div className="relative max-h-[96vh] w-full max-w-lg rounded-[12px] overflow-hidden border border-[#E4E5E7] bg-white shadow-[0_20px_80px_rgba(0,0,0,0.28)]">
        <div className="absolute right-14 top-4 z-10">
          <LocaleSwitcher />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E5E7] bg-[#F5F5F5] text-[#62646A] transition hover:bg-[#EFEFEF] hover:text-[#222325]"
        >
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}
