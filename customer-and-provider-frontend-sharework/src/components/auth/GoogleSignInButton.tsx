"use client";

import { useEffect, useRef, useState } from "react";

const GIS_SRC = "https://accounts.google.com/gsi/client";

export function googleSignInConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim());
}

type GoogleCredentialResponse = { credential?: string };

type GoogleId = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void;
  disableAutoSelect?: () => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gisLoader: Promise<void> | null = null;

function loadGoogleIdentity(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoader) return gisLoader;
  gisLoader = new Promise((resolve, reject) => {
    const finish = () => {
      if (window.google?.accounts?.id) resolve();
      else reject(new Error("Google sign-in could not be loaded."));
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener("error", () => reject(new Error("Google sign-in could not be loaded.")), {
        once: true,
      });
      return;
    }
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = () => reject(new Error("Google sign-in could not be loaded."));
    document.head.appendChild(script);
  });
  return gisLoader;
}

export default function GoogleSignInButton({
  onCredential,
  disabled = false,
}: {
  onCredential: (credential: string) => void;
  disabled?: boolean;
}) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const hostRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const disabledRef = useRef(disabled);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    onCredentialRef.current = onCredential;
    disabledRef.current = disabled;
  }, [onCredential, disabled]);

  useEffect(() => {
    if (!clientId || !hostRef.current) return;
    let cancelled = false;
    loadGoogleIdentity()
      .then(() => {
        const id = window.google?.accounts?.id;
        const host = hostRef.current;
        if (cancelled || !id || !host) return;
        id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (disabledRef.current || !response.credential) return;
            onCredentialRef.current(response.credential);
          },
          auto_select: false,
          cancel_on_tap_outside: false,
          use_fedcm_for_prompt: false,
        });
        id.disableAutoSelect?.();
        host.replaceChildren();
        const width = Math.min(400, Math.max(280, host.parentElement?.clientWidth || 320));
        id.renderButton(host, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          width,
          logo_alignment: "left",
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        gisLoader = null;
        setLoadError(error instanceof Error ? error.message : "Google sign-in could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (!clientId) {
    return (
      <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-[12.5px] leading-relaxed text-amber-950">
        Google sign-in is not configured. Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in the frontend environment and restart the frontend.
      </p>
    );
  }

  return (
    <div className="space-y-2" data-testid="google-sign-in">
      <div
        className={`flex justify-center ${disabled ? "pointer-events-none opacity-60" : ""}`}
        aria-busy={disabled || undefined}
      >
        <div ref={hostRef} className="min-h-11 w-full max-w-[400px]" />
      </div>
      {loadError ? (
        <p role="alert" className="text-center text-[12px] text-red-600">
          {loadError}
        </p>
      ) : null}
    </div>
  );
}
