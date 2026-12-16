"use client";

import { useState } from "react";
import AuthDialog from "@/components/auth/AuthDialog";
import AuthForm, { type AuthDestination } from "@/components/auth/AuthForm";
import type { SignInIntent, SignInSource } from "@/components/app/SpaNav";

/**
 * Sign in / join surface rendered by public pages (search and provider
 * profiles) so visitors can authenticate without being sent to the landing
 * page. Signing up expands into a full page for the complete provider form.
 */
export default function InlineAuthModal({
  onClose,
  onEnter,
}: {
  onClose: () => void;
  onEnter: (destination: AuthDestination) => void;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [handoff, setHandoff] = useState<{ intent: SignInIntent; source: SignInSource; email: string } | null>(
    null,
  );

  return (
    <AuthDialog
      label={mode === "login" ? "Sign in" : "Join ShareWork"}
      variant="modal"
      onClose={onClose}
    >
      <AuthForm
        initialMode={mode}
        initialRole="provider"
        signInIntent={handoff?.intent ?? "provider"}
        signInSource={handoff?.source ?? "direct"}
        signInEmail={handoff?.email ?? ""}
        layout="modal"
        onModeChange={setMode}
        onSignInHandoff={(intent, source = "direct", email = "") => {
          if (source === "wizard" && (intent === "customer" || intent === "provider")) {
            setHandoff({ intent, source, email });
            return;
          }
          setHandoff(null);
        }}
        onEnter={onEnter}
      />
    </AuthDialog>
  );
}
