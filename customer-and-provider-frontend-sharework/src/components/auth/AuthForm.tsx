"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ArrowRight } from "@/components/icons/HtmlIcons";
import { ApiError } from "@/lib/api";
import { continueGoogleLink, resendEmailOtp, signIn, signInWithGoogle, signInWithGoogleProvider, verifyEmailOtp, type Role } from "@/lib/auth";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import type { GoogleAuthResult } from "@/lib/auth";
import { useOptionalSpaNav, type SignInIntent, type SignInSource } from "@/components/app/SpaNav";
import { resumeChatTarget } from "@/lib/chat";
import { clearChatTarget, readChatTarget, rememberChatNotice } from "@/lib/chat-target";
import { clearConversationTarget, readConversationTarget } from "@/lib/conversation-link";
import { takePendingView } from "@/lib/spa-session";
import ForgotPasswordFlow from "@/components/auth/ForgotPasswordFlow";
import SignupWizard from "@/components/auth/SignupWizard";
import { SIGN_IN_FAILURE, validateEmail, validateLoginPassword } from "@/lib/validation";

type Mode = "login" | "signup";

interface LoginValues {
  email: string;
  password: string;
  otp: string;
}

const EMPTY: LoginValues = { email: "", password: "", otp: "" };

type LoginChoice = "customer" | "provider";

// Providers are the only accounts this build signs in or signs up.
const choiceFromIntent = (_intent: SignInIntent): LoginChoice => "provider";

/** Customer accounts are hidden for now; only provider accounts may sign in. */
const CUSTOMER_ACCOUNTS_DISABLED =
  "Customer accounts are not available right now. Sign in with a provider account.";

const otpErrorText = (err: { message?: string }) => {
  const message = err.message ?? "Something went wrong. Try again.";
  if (/expired/i.test(message)) return "That code has expired. Tap Resend OTP to get a new one.";
  if (/too many attempts/i.test(message)) return "Too many incorrect tries. Tap Resend OTP to get a new code.";
  if (/too many otp requests/i.test(message)) return "Too many OTP requests. Try again later.";
  return message;
};

/** Where the person should end up once they are signed in. */
export type AuthDestination =
  | { kind: "messages"; conversationId: string }
  | { kind: "provider"; providerId: string }
  | { kind: "home"; role: Role };

/**
 * Sign-in dialog and the entry point for joining. Joining hands over to the
 * multi-step SignupWizard; signing in stays a compact single form.
 */
export default function AuthForm({
  initialMode = "login",
  layout = "modal",
  onEnter,
  onModeChange,
  signInIntent = "customer",
  signInSource = "direct",
  signInEmail = "",
  initialSignupRole = null,
  onSignInHandoff,
}: {
  initialMode?: Mode;
  /** Kept for existing hosts. Role cards follow signInIntent, not this value. */
  initialRole?: Role;
  /** Pre-selects the signup path so an explicit provider/customer CTA skips the role question. */
  initialSignupRole?: "customer" | "provider" | null;
  /** Joining is a full page; signing in stays a compact dialog. */
  layout?: "modal" | "page";
  /**
   * Standalone hosts (the public provider page) handle the destination themselves.
   * When omitted the form drives the workspace SPA.
   */
  onEnter?: (destination: AuthDestination) => void;
  /** Lets the host switch its chrome when the form moves between modes. */
  onModeChange?: (mode: Mode) => void;
  /** "choose" shows the role cards. A role opens that login form directly. */
  signInIntent?: SignInIntent;
  /** "wizard" means Back returns to signup instead of the role cards. */
  signInSource?: SignInSource;
  /** Email carried across a SignupWizard handoff if this form remounts. */
  signInEmail?: string;
  /** Reports a SignupWizard Sign In before the login form is shown. */
  onSignInHandoff?: (intent: SignInIntent, source?: SignInSource, email?: string) => void;
  next?: string;
}) {
  const spa = useOptionalSpaNav();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState<LoginValues>({
    ...EMPTY,
    email: signInSource === "wizard" ? signInEmail : "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"email" | "password" | "otp", string>>>({});
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [otpPending, setOtpPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resetOpen, setResetOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginRole, setLoginRole] = useState<Role>("provider");
  const [pickedRole, setPickedRole] = useState<LoginChoice | null>(choiceFromIntent(signInIntent));
  const [fromWizard, setFromWizard] = useState(signInSource === "wizard");
  const [seenIntent, setSeenIntent] = useState(signInIntent);
  const [seenSource, setSeenSource] = useState(signInSource);
  const [handoffIntent, setHandoffIntent] = useState<SignInIntent | null>(null);
  const [googleFlow, setGoogleFlow] = useState<
    | { kind: "link"; credential: string; email: string }
    | { kind: "verify"; credential: string; email: string; channel: "account" | "link" }
    | null
  >(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const googleLock = useRef(false);
  if (seenIntent !== signInIntent || seenSource !== signInSource) {
    const handoff = handoffIntent === signInIntent;
    setSeenIntent(signInIntent);
    setSeenSource(signInSource);
    if (handoff) setHandoffIntent(null);
    else if (handoffIntent) setHandoffIntent(null);
    if (!handoff) {
      setFromWizard(signInSource === "wizard");
      setPickedRole("provider");
      setLoginRole("provider");
      setValues(EMPTY);
      setErrors({});
      setMessage(null);
      setOtpPending(false);
      setCooldown(0);
      setSubmitted(false);
      setResetOpen(false);
      setGoogleFlow(null);
      setGoogleBusy(false);
    }
  }

  // Keep in sync when the host opens Sign In vs Join separately.
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  if (prevInitialMode !== initialMode) {
    setPrevInitialMode(initialMode);
    setMode(initialMode);
    setErrors({});
    setMessage(null);
    setOtpPending(false);
    setCooldown(0);
    setSubmitted(false);
  }

  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const startCooldown = (seconds?: number) => {
    setCooldown(Math.max(0, Math.ceil(seconds ?? 45)));
  };

  const enterApp = (userRole: Role) => {
    // A visitor who asked for a protected view before signing in lands there
    // instead of the default workspace screen.
    const pendingView = takePendingView();
    const navigate = (destination: AuthDestination) => {
      if (onEnter) {
        onEnter(destination);
        return;
      }
      if (!spa) return;
      spa.closeAuth();
      if (destination.kind === "messages") {
        spa.setView("messages", { inboxName: destination.conversationId });
      } else if (destination.kind === "provider") {
        spa.setView("freelancer", { expertName: destination.providerId });
      } else if (pendingView && destination.role === "customer") {
        spa.setView(pendingView);
      } else {
        spa.goApp(destination.role === "provider" ? "dashboard" : "discover");
      }
    };
    const target = readConversationTarget();
    if (target && userRole !== "admin") {
      clearConversationTarget();
      clearChatTarget();
      navigate({ kind: "messages", conversationId: target });
      return;
    }
    const chatTarget = readChatTarget();
    if (chatTarget && userRole === "customer") {
      // Falling back to the provider's profile keeps the request in view instead of
      // dropping the customer on the discovery list they signed in to leave.
      const openProviderProfile = () => navigate({ kind: "provider", providerId: chatTarget.providerId });
      clearChatTarget();
      spa?.closeAuth();
      void resumeChatTarget(chatTarget)
        .then((outcome) => {
          if (outcome.kind === "messages") {
            navigate({ kind: "messages", conversationId: outcome.conversationId });
            return;
          }
          openProviderProfile();
        })
        .catch(() => {
          rememberChatNotice({
            requestId: "",
            message: "Your chat request could not be started. Open the provider and try Chat again.",
          });
          openProviderProfile();
        });
      return;
    }
    if (chatTarget) clearChatTarget();
    navigate({ kind: "home", role: userRole });
  };

  const loginErrors = (next: LoginValues) => {
    const nextErr: Partial<Record<"email" | "password", string>> = {};
    const emailError = validateEmail(next.email);
    if (emailError) nextErr.email = emailError;
    const passwordError = validateLoginPassword(next.password);
    if (passwordError) nextErr.password = passwordError;
    return nextErr;
  };

  const setField = (key: keyof LoginValues) => (value: string) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (otpPending) {
      if (!submitted) return;
      setErrors((existing) => ({
        ...existing,
        otp: /^\d{6}$/.test(next.otp.trim()) ? undefined : "Enter the 6-digit OTP.",
      }));
      return;
    }
    setErrors((existing) => {
      if (!submitted && !existing[key as "email" | "password"]) return existing;
      const full = loginErrors(next);
      if (submitted) return full;
      const text = full[key as "email" | "password"];
      if (!text) {
        const cleared = { ...existing };
        delete cleared[key as "email" | "password"];
        return cleared;
      }
      return { ...existing, [key]: text };
    });
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setMessage(null);
    setOtpPending(false);
    setCooldown(0);
    setSubmitted(false);
    setGoogleFlow(null);
    setGoogleBusy(false);
  };

  const applyGoogleResult = (credential: string, result: GoogleAuthResult) => {
    if (result.outcome.status === "session" && result.user) {
      enterApp(result.user.role);
      return;
    }
    if (result.outcome.status === "link") {
      setGoogleFlow({ kind: "link", credential, email: result.outcome.email });
      setOtpPending(false);
      setMessage({
        type: "success",
        text: "This email already has a ShareWork account. Enter its password to link Google, or email yourself a code.",
      });
      return;
    }
    if (result.outcome.status === "verify") {
      setGoogleFlow({
        kind: "verify",
        credential,
        email: result.outcome.email,
        channel: result.outcome.channel,
      });
      setOtpPending(true);
      startCooldown(result.outcome.retryAfterSeconds);
      setMessage({
        type: "success",
        text: "Enter the OTP sent to your email to verify this account.",
      });
      return;
    }
    if (result.outcome.status === "invalid") {
      setMessage({ type: "error", text: result.outcome.message });
    }
  };

  const beginGoogle = () => {
    if (googleLock.current || loading) return false;
    googleLock.current = true;
    setGoogleBusy(true);
    setMessage(null);
    return true;
  };

  const endGoogle = () => {
    googleLock.current = false;
    setGoogleBusy(false);
  };

  const handleGoogleCredential = async (credential: string) => {
    if (!beginGoogle()) return;
    try {
      const result =
        loginRole === "provider"
          ? await signInWithGoogleProvider(credential)
          : await signInWithGoogle(credential);
      applyGoogleResult(credential, result);
    } catch (err) {
      const apiError = err as ApiError;
      setMessage({ type: "error", text: apiError.message ?? "Google sign-in failed." });
    } finally {
      endGoogle();
    }
  };

  const linkGoogleWithPassword = async () => {
    if (googleFlow?.kind !== "link" || googleLock.current || loading) return;
    if (!values.password) {
      setErrors((existing) => ({ ...existing, password: "Password is required." }));
      return;
    }
    if (!beginGoogle()) return;
    try {
      applyGoogleResult(
        googleFlow.credential,
        await continueGoogleLink({ credential: googleFlow.credential, password: values.password }),
      );
    } catch (err) {
      const apiError = err as ApiError;
      setMessage({ type: "error", text: apiError.message ?? "Could not link this Google account." });
    } finally {
      endGoogle();
    }
  };

  const sendGoogleLinkCode = async () => {
    if (googleFlow?.kind !== "link" || !beginGoogle()) return;
    try {
      applyGoogleResult(
        googleFlow.credential,
        await continueGoogleLink({ credential: googleFlow.credential, sendOtp: true }),
      );
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.status === 429) startCooldown(apiError.retryAfterSeconds ?? 45);
      setMessage({ type: "error", text: otpErrorText(apiError) });
    } finally {
      endGoogle();
    }
  };

  const reportFailure = (err: unknown) => {
    const apiError = err as ApiError;
    setErrors((prev) => ({ ...prev, ...(apiError.fields ?? {}) }));
    setMessage({
      type: "error",
      text: otpPending ? otpErrorText(apiError) : (apiError.message ?? "Something went wrong. Try again."),
    });
    setLoading(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (otpPending) {
      if (!/^\d{6}$/.test(values.otp.trim())) {
        setSubmitted(true);
        setErrors((existing) => ({ ...existing, otp: "Enter the 6-digit OTP." }));
        return;
      }
      if (googleFlow?.kind === "verify" && googleFlow.channel === "link") {
        if (!beginGoogle()) return;
        setLoading(true);
        try {
          applyGoogleResult(
            googleFlow.credential,
            await continueGoogleLink({ credential: googleFlow.credential, otp: values.otp.trim() }),
          );
        } catch (err) {
          reportFailure(err);
        } finally {
          endGoogle();
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      try {
        const email = googleFlow?.kind === "verify" ? googleFlow.email || values.email.trim() : values.email.trim();
        const user = await verifyEmailOtp({ email, otp: values.otp.trim() });
        if (user.role !== "provider") {
          setMessage({ type: "error", text: CUSTOMER_ACCOUNTS_DISABLED });
          setLoading(false);
          return;
        }
        enterApp(user.role);
      } catch (err) {
        reportFailure(err);
      }
      return;
    }

    setSubmitted(true);
    const nextErr = loginErrors(values);
    setErrors(nextErr);
    if (Object.keys(nextErr).length > 0) return;
    setLoading(true);
    try {
      const result = await signIn({ email: values.email.trim(), password: values.password });
      if (result.user.role !== "provider") {
        setMessage({ type: "error", text: CUSTOMER_ACCOUNTS_DISABLED });
        setLoading(false);
        return;
      }
      if (result.requiresVerification || !result.user.isVerified) {
        setOtpPending(true);
        startCooldown(result.retryAfterSeconds);
        setMessage({ type: "success", text: "Enter the OTP sent to your email to verify this account." });
        setLoading(false);
        return;
      }
      enterApp(result.user.role);
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.status === 401) {
        setErrors({ password: SIGN_IN_FAILURE });
        setMessage(null);
        setLoading(false);
        return;
      }
      reportFailure(err);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || googleLock.current) return;
    if (googleFlow?.kind !== "verify" && !values.email.trim()) return;
    googleLock.current = true;
    setResending(true);
    setMessage(null);
    try {
      const result =
        googleFlow?.kind === "verify" && googleFlow.channel === "link"
          ? await continueGoogleLink({ credential: googleFlow.credential, sendOtp: true })
          : await resendEmailOtp({
              email: googleFlow?.kind === "verify" ? googleFlow.email || values.email.trim() : values.email.trim(),
              purpose: "verify",
            });
      if ("outcome" in result) {
        applyGoogleResult(googleFlow?.kind === "verify" ? googleFlow.credential : "", result);
        return;
      }
      startCooldown(result.retryAfterSeconds);
      setValues((current) => ({ ...current, otp: "" }));
      setMessage({ type: "success", text: "A new OTP was sent to your email." });
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.status === 429) startCooldown(apiError.retryAfterSeconds ?? 45);
      setMessage({ type: "error", text: otpErrorText(apiError) });
    } finally {
      googleLock.current = false;
      setResending(false);
    }
  };

  if (mode === "signup") {
    return (
      <SignupWizard
        initialRole="provider"
        onEnter={enterApp}
        onSwitchToLogin={(email) => {
          if (onSignInHandoff) setHandoffIntent("provider");
          onSignInHandoff?.("provider", "wizard", email);
          setFromWizard(true);
          setPickedRole("provider");
          setLoginRole("provider");
          setValues({ ...EMPTY, email });
          setErrors({});
          setSubmitted(false);
          setMessage(null);
          setOtpPending(false);
          setCooldown(0);
          switchMode("login");
        }}
      />
    );
  }

  if (resetOpen) {
    return (
      <div className={layout === "page" ? "" : "p-6 sm:p-7"}>
        <ForgotPasswordFlow
          initialEmail={values.email}
          onBackToSignIn={(email) => {
            setResetOpen(false);
            setValues({ ...EMPTY, email });
            setErrors({});
            setMessage(null);
            setLoading(false);
            setOtpPending(false);
            setResending(false);
            setCooldown(0);
          }}
        />
      </div>
    );
  }

  const chooseLoginRole = (role: LoginChoice) => {
    setLoginRole(role);
    setPickedRole(role);
    setFromWizard(false);
    setErrors({});
    setMessage(null);
    setSubmitted(false);
    setOtpPending(false);
    setCooldown(0);
    setGoogleFlow(null);
    setGoogleBusy(false);
    setValues((current) => ({ ...EMPTY, email: current.email }));
  };

  const returnToRoleChoice = () => {
    setPickedRole("provider");
    setLoginRole("provider");
    setFromWizard(false);
    setErrors({});
    setMessage(null);
    setSubmitted(false);
    setLoading(false);
    setOtpPending(false);
    setResending(false);
    setCooldown(0);
    setShowPassword(false);
    setGoogleFlow(null);
    setGoogleBusy(false);
    googleLock.current = false;
    setValues((current) => ({ ...EMPTY, email: current.email }));
  };

  const returnToWizard = () => {
    if (onSignInHandoff) {
      onSignInHandoff("provider", "direct");
    }
    setPickedRole("provider");
    setLoginRole("provider");
    setFromWizard(false);
    switchMode("signup");
  };

  const inputClass =
    "h-12 w-full rounded-lg border border-zinc-200 bg-white px-5 text-[14px] text-zinc-900 outline-none placeholder:text-zinc-400 transition-all focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/5";
  const controlClass = (invalid?: string) =>
    `${inputClass}${invalid ? " border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}`;
  const showRoleBack =
    pickedRole !== null &&
    fromWizard &&
    !otpPending &&
    !googleFlow &&
    !googleBusy;

  return (
    <div
      className={`${layout === "page" ? "w-full" : ""} flex flex-col font-sans`}
      data-testid="sign-in-form"
      data-role={loginRole}
    >
      <div className="border-b border-black/10 px-6 pt-6 pb-3 pr-24 sm:px-7 sm:pr-24">
        {showRoleBack ? (
          <button
            type="button"
            data-testid="sign-in-role-back"
            onClick={fromWizard ? returnToWizard : returnToRoleChoice}
            className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#62646A] transition hover:text-[#222325]"
          >
            <ArrowLeft size={15} /> Back
          </button>
        ) : null}
        <h2 className="text-[22px] font-extrabold tracking-tight text-zinc-900">
          Sign in to ShareWork
        </h2>
        <p className="mt-1 text-[13px] text-zinc-500">
          {loginRole === "provider" ? "I want to offer my services" : "I need a service"}
        </p>
      </div>

      <div className="custom-scrollbar max-h-[75vh] overflow-y-auto overflow-x-hidden">
        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-6 pt-5 pb-2 sm:px-7">
          {otpPending ? (
            <div className="space-y-4 rounded-2xl border border-zinc-100 bg-zinc-50 p-5">
              <div>
                <h3 className="text-[16px] font-bold text-zinc-900">Verify your email</h3>
                <p className="mt-1 text-[13px] text-zinc-500">
                  We sent a 6-digit code to{" "}
                  <span className="font-medium text-zinc-800">
                    {(googleFlow?.kind === "verify" && googleFlow.email) || values.email}
                  </span>
                </p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-semibold text-zinc-700">OTP Code</span>
                <input
                  name="otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={values.otp}
                  placeholder="000000"
                  onChange={(event) => setField("otp")(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  className={`${inputClass} text-center text-[18px] font-semibold tracking-[0.4em]`}
                />
                {errors.otp && (
                  <p className="mt-1.5 min-w-0 break-words text-[12px] text-red-600">{errors.otp}</p>
                )}
              </label>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <GoogleSignInButton disabled={googleBusy || loading} onCredential={handleGoogleCredential} />
                {loginRole === "customer" && googleFlow?.kind === "link" ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={googleBusy || loading}
                      onClick={linkGoogleWithPassword}
                      className="flex h-11 w-full items-center justify-center rounded-full border border-zinc-300 text-[13px] font-semibold text-zinc-900 disabled:cursor-not-allowed disabled:text-zinc-400"
                    >
                      {googleBusy ? "Linking…" : "Link Google with this password"}
                    </button>
                    <button
                      type="button"
                      disabled={googleBusy || loading}
                      onClick={sendGoogleLinkCode}
                      className="h-10 w-full text-[13px] font-medium text-zinc-500 hover:text-zinc-900 disabled:cursor-not-allowed disabled:text-zinc-400"
                    >
                      Email me a code
                    </button>
                  </div>
                ) : null}
                <p className="text-center text-[12px] text-zinc-400">or</p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-semibold text-zinc-700">
                  Email Address
                </span>
                <input
                  name="email"
                  type="email"
                  value={values.email}
                  placeholder="you@company.com"
                  onChange={(event) => setField("email")(event.target.value)}
                  className={controlClass(errors.email)}
                  autoComplete="email"
                  aria-invalid={errors.email ? true : undefined}
                />
                {errors.email && (
                  <p role="alert" className="mt-1.5 min-w-0 break-words text-[12px] text-red-600">
                    {errors.email}
                  </p>
                )}
              </label>

              <label className="block">
                <span className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-zinc-700">Password</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setErrors({});
                      setResetOpen(true);
                    }}
                    className="text-[12px] font-medium text-zinc-500 hover:text-zinc-900"
                  >
                    Forgot Password?
                  </button>
                </span>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={values.password}
                    placeholder="••••••••"
                    onChange={(event) => setField("password")(event.target.value)}
                    className={`${controlClass(errors.password)} pr-10`}
                    autoComplete="current-password"
                    aria-invalid={errors.password ? true : undefined}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  >
                    <EyeIcon off={showPassword} />
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1 min-w-0 break-words text-[12px] text-red-600">
                    {errors.password}
                  </p>
                )}
              </label>
            </>
          )}

          {message && (
            <div
              role={message.type === "error" ? "alert" : "status"}
              className={`rounded-xl px-4 py-2.5 text-[13px] ${
                message.type === "error"
                  ? "bg-red-50 text-red-700 border border-red-100"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-100"
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={
              loading || googleBusy || (otpPending && !/^\d{6}$/.test(values.otp.trim()))
            }
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 text-[14px] font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
          >
            {loading
              ? otpPending
                ? "Verifying…"
                : "Signing in…"
              : otpPending
                ? "Verify OTP"
                : "Sign In"}
            {!loading && !otpPending && <ArrowRight size={16} />}
          </button>

          {otpPending && (
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="h-10 w-full text-[13px] font-medium text-zinc-500 hover:text-zinc-800 disabled:cursor-not-allowed disabled:text-zinc-400"
            >
              {resending ? "Sending a new OTP…" : cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          )}
        </form>

        {!otpPending && (
          <div className="px-6 pb-6 pt-2 text-center sm:px-7">
            <p className="text-[13px] text-zinc-500">
              Don&apos;t have account?{" "}
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className="font-semibold text-zinc-900 underline underline-offset-2"
              >
                Join now
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function EyeIcon({ off }: { off?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="m3 3 18 18" />}
    </svg>
  );
}
