"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mail,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import PhoneField from "@/components/auth/PhoneField";
import AvatarUploader from "@/components/common/AvatarUploader";
import CredentialsStep from "@/components/auth/signup/CredentialsStep";
import ServiceCategoriesStep from "@/components/auth/signup/ServiceCategoriesStep";
import { ApiError } from "@/lib/api";
import { continueGoogleLink, resendEmailOtp, signUp, signInWithGoogle, signInWithGoogleProvider, verifyEmailOtp, type GoogleAuthResult, type Role } from "@/lib/auth";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { PASSWORD_GUIDANCE } from "@/lib/passwordReset";
import { MAX_SUB_CATEGORIES, TALENT_AVAILABILITY_STATUSES, TALENT_EMPLOYMENT_PREFERENCES } from "@/lib/express";
import { categoryUsesHourlyPricing } from "@/lib/constants";
import { providerCategoriesRequirements } from "@/lib/providerRequirements";
import {
  EMPTY_SIGNUP_DRAFT,
  SIGNUP_FOCUS_ORDER,
  TERMS_REQUIRED,
  buildSignupPayload,
  draftCategories,
  isSignupReady,
  parseSkills,
  providerAccountFieldErrors,
  providerAvatarError,
  signupFieldErrors,
  type SignupAvatarFile,
  type SignupDraft,
  type SignupErrorField,
  type SignupKind,
  type SignupResumeFile,
} from "@/lib/signupForm";
import type { CountryCode } from "libphonenumber-js/max";

type SignupRole = "customer" | "provider";
type StepId = "basic" | "categories" | "profile" | "credentials" | "pricing" | "account" | "review";

const CUSTOMER_STEPS: StepId[] = ["basic", "account", "review"];
const PROVIDER_STEPS: StepId[] = ["account"];

const STEP_LABELS: Record<StepId, string> = {
  basic: "Basic info",
  categories: "Service",
  profile: "Profile",
  credentials: "Experience",
  pricing: "Pricing",
  account: "Account",
  review: "Create account",
};

const STEP_FIELDS: Record<StepId, SignupErrorField[]> = {
  basic: ["name", "email", "phone"],
  categories: ["category", "subCategories"],
  profile: ["avatar", "title", "bio", "skills", "yearsOfExperience", "portfolioUrl", "githubUrl"],
  credentials: ["certifications", "education", "resume"],
  pricing: ["hourlyRate", "employmentPreference", "availabilityStatus", "expectedSalary", "experience"],
  account: ["password", "confirm"],
  review: [],
};

const inputClass =
  "h-12 w-full rounded-xl border border-[#E4E5E7] bg-white px-4 text-[14px] text-[#222325] outline-none placeholder:text-[#A0A0A5] transition focus:border-[#222325] focus:ring-2 focus:ring-[#222325]/5";
const controlClass = (invalid?: string) =>
  `${inputClass}${invalid ? " border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}`;
const labelClass = "mb-1.5 block text-[12px] font-semibold text-[#444]";
const hintClass = "mt-1.5 block text-[11.5px] leading-snug text-[#929292]";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 min-w-0 break-words text-[12px] text-red-600">
      {message}
    </p>
  );
}

function StepHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#222325] sm:text-[30px]">
        {title}
      </h1>
      <p className="mt-2 max-w-[560px] text-[13.5px] leading-relaxed text-[#62646A]">{subtitle}</p>
    </div>
  );
}

function fieldsForStep(step: StepId, role: SignupRole): SignupErrorField[] {
  if (step === "account" && role === "provider") return ["name", "email", "password", "confirm"];
  if (step === "basic" && role === "provider") return [...STEP_FIELDS.basic, "location"];
  return STEP_FIELDS[step];
}

const FIELD_INPUT: Partial<Record<SignupErrorField, string>> = {
  name: "name",
  email: "email",
  phone: "phone",
  location: "location",
  title: "title",
  bio: "bio",
  password: "password",
  confirm: "confirm",
};

const otpErrorText = (err: { message?: string }) => {
  const message = err.message ?? "Something went wrong. Try again.";
  if (/expired/i.test(message)) return "That code has expired. Tap Resend OTP to get a new one.";
  if (/too many attempts/i.test(message)) return "Too many incorrect tries. Tap Resend OTP to get a new code.";
  if (/too many otp requests/i.test(message)) return "Too many OTP requests. Try again later.";
  return message;
};

function ReviewGroup({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-[#EFEFF1] py-3 first:pt-0 last:border-0 last:pb-0">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#929292]">
          {title}
        </h3>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11.5px] font-semibold text-[#E11D25] transition hover:underline"
        >
          Edit
        </button>
      </div>
      {children}
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-0.5 text-[12.5px]">
      <span className="shrink-0 text-[#62646A]">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-[#222325]">{value || "—"}</span>
    </div>
  );
}

/**
 * Multi-step signup. Customers get three steps (basics, account, review);
 * providers get the full onboarding sequence and finish on a review step.
 * All state lives here so moving between steps never loses input.
 */
export default function SignupWizard({
  onEnter,
  onSwitchToLogin,
  initialRole = null,
}: {
  onEnter: (role: Role) => void;
  onSwitchToLogin: (email: string, role: SignupRole | null) => void;
  /** Explicit choice from a role-specific CTA: the role is already selected and confirmed. */
  initialRole?: SignupRole | null;
}) {
  // Provider signup only for now: customers cannot create or sign in to an account.
  const [role] = useState<SignupRole | null>("provider");
  const [emailOpen, setEmailOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<SignupDraft>({ ...EMPTY_SIGNUP_DRAFT });
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>(DEFAULT_PHONE_COUNTRY);
  const [touched, setTouched] = useState<Partial<Record<SignupErrorField, boolean>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<SignupErrorField, string>>>({});
  const [resume, setResume] = useState<SignupResumeFile | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<SignupAvatarFile | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [otpPending, setOtpPending] = useState(false);
  const [googleFlow, setGoogleFlow] = useState<
    | { kind: "link"; credential: string; email: string }
    | { kind: "verify"; credential: string; email: string; channel: "account" | "link" }
    | null
  >(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const googleLock = useRef(false);
  const [linkPassword, setLinkPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const steps = role === "provider" ? PROVIDER_STEPS : CUSTOMER_STEPS;
  const safeIndex = Math.min(stepIndex, steps.length - 1);
  const step = steps[safeIndex];
  const kind: SignupKind = role === "provider" ? "provider" : "individual";
  const categories = draftCategories(draft);
  const requirements = providerCategoriesRequirements(categories);
  const skills = parseSkills(draft.skills);
  const isLastStep = role !== null && safeIndex === steps.length - 1;
  const avatarIssue = role === "provider" ? providerAvatarError(avatar) : undefined;
  const ready =
    role !== null && isSignupReady(draft, kind, phoneCountry, resume) && !avatarIssue;

  const validationErrors = role
    ? signupFieldErrors(draft, kind, phoneCountry, resume)
    : {};
  const allErrors = {
    ...validationErrors,
    ...(avatarIssue ? { avatar: avatarIssue } : {}),
    ...serverErrors,
  };
  const stepErrors: Partial<Record<SignupErrorField, string>> = {};
  if (role) {
    for (const field of fieldsForStep(step, role)) {
      if (allErrors[field] && (showErrors || touched[field])) stepErrors[field] = allErrors[field];
    }
  }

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

  const patch = (change: Partial<SignupDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setServerErrors((current) => {
      if (Object.keys(current).length === 0) return current;
      const next = { ...current };
      for (const key of Object.keys(change) as SignupErrorField[]) delete next[key];
      return next;
    });
  };

  const setField = (key: keyof SignupDraft) => (value: string) =>
    patch({ [key]: value } as Partial<SignupDraft>);

  const touch = (field: SignupErrorField) => {
    setTouched((current) => (current[field] ? current : { ...current, [field]: true }));
  };

  const scrollTop = () => {
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const focusField = (field?: SignupErrorField) => {
    const name = field ? FIELD_INPUT[field] : null;
    if (!name) return;
    window.requestAnimationFrame(() => {
      const element = formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`);
      element?.focus();
      element?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const jumpTo = (target: StepId) => {
    const index = steps.indexOf(target);
    if (index >= 0) setStepIndex(index);
    setShowErrors(false);
    scrollTop();
  };

  const jumpToField = (field: SignupErrorField) => {
    if (!role) return;
    const target = steps.find((candidate) =>
      fieldsForStep(candidate, role).includes(field),
    );
    if (target) jumpTo(target);
    focusField(field);
    setShowErrors(true);
  };

  const validateStep = () => {
    if (!role) return false;
    const fields = fieldsForStep(step, role);
    const invalid = fields.filter((field) => validationErrors[field] || serverErrors[field]);
    if (invalid.length === 0) return true;
    setShowErrors(true);
    setTouched((current) => {
      const next = { ...current };
      for (const field of invalid) next[field] = true;
      return next;
    });
    focusField(invalid[0]);
    return false;
  };

  const goNext = () => {
    if (!role) return;
    if (!validateStep()) return;
    if (safeIndex < steps.length - 1) {
      setStepIndex(safeIndex + 1);
      setShowErrors(false);
      scrollTop();
      return;
    }
    void submit();
  };

  const goBack = () => {
    if (safeIndex === 0) {
      setEmailOpen(false);
      setStepIndex(0);
      setShowErrors(false);
      scrollTop();
      return;
    }
    setStepIndex(safeIndex - 1);
    setShowErrors(false);
    scrollTop();
  };

  const toggleCategory = (category: string) => {
    setDraft((current) => {
      const currentCategories = draftCategories(current);
      // A provider offers exactly one service. Selecting another replaces it
      // and clears specialities that belonged to the previous category.
      if (currentCategories.length === 1 && currentCategories[0] === category) return current;
      return {
        ...current,
        categories: [category],
        category,
        subCategories: [],
      };
    });
  };

  const toggleSub = (value: string) => {
    setDraft((current) => {
      if (current.subCategories.includes(value)) {
        return {
          ...current,
          subCategories: current.subCategories.filter((item) => item !== value),
        };
      }
      if (current.subCategories.length >= MAX_SUB_CATEGORIES) return current;
      return { ...current, subCategories: [...current.subCategories, value] };
    });
  };

  const addSub = (value: string) => {
    const clean = value.trim().slice(0, 30);
    if (!clean) return;
    setDraft((current) => {
      const already = current.subCategories.some(
        (item) => item.toLowerCase() === clean.toLowerCase(),
      );
      if (already || current.subCategories.length >= MAX_SUB_CATEGORIES) return current;
      return { ...current, subCategories: [...current.subCategories, clean] };
    });
  };

  const addSkill = (raw: string) => {
    const value = raw.trim().replace(/,+$/, "");
    if (!value) return;
    setDraft((current) => ({
      ...current,
      skills: parseSkills([...parseSkills(current.skills), value].join(", ")).join(", "),
    }));
    setSkillInput("");
  };

  const removeSkill = (value: string) => {
    setDraft((current) => ({
      ...current,
      skills: parseSkills(current.skills)
        .filter((skill) => skill !== value)
        .join(", "),
    }));
  };

  const handleResume = (file?: File) => {
    if (!file) return;
    setResumeError(null);
    if (file.type !== "application/pdf") {
      setResumeError("Upload your resume as a PDF.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setResumeError("That file is larger than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.includes(",") ? result.slice(result.indexOf(",") + 1) : "";
      if (!base64) {
        setResumeError("Could not read that file.");
        return;
      }
      setResume({ fileName: file.name, mimeType: "application/pdf", size: file.size, dataBase64: base64 });
      setServerErrors((current) => {
        if (!current.resume) return current;
        const next = { ...current };
        delete next.resume;
        return next;
      });
    };
    reader.onerror = () => setResumeError("Could not read that file.");
    reader.readAsDataURL(file);
  };

  const handleAvatar = (file?: File) => {
    if (!file) return;
    setAvatarError(null);
    const allowed = ["image/jpeg", "image/png", "image/webp"] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setAvatarError("Upload a JPG, PNG or WebP picture.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("That picture is larger than 5 MB.");
      return;
    }

    // Downscale before sending: a phone photo would otherwise blow past the
    // signup body limit when it travels next to a resume.
    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      try {
        const maxEdge = 800;
        const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          setAvatarError("Could not read that picture.");
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        const previewUrl = canvas.toDataURL("image/jpeg", 0.85);
        const base64 = previewUrl.includes(",")
          ? previewUrl.slice(previewUrl.indexOf(",") + 1)
          : "";
        if (!base64) {
          setAvatarError("Could not read that picture.");
          return;
        }
        setAvatar({
          fileName: `${file.name.replace(/\.[^.]+$/, "")}.jpg`,
          mimeType: "image/jpeg",
          size: Math.round((base64.length * 3) / 4),
          dataBase64: base64,
          previewUrl,
        });
        setServerErrors((current) => {
          if (!current.avatar) return current;
          const next = { ...current };
          delete next.avatar;
          return next;
        });
      } catch {
        setAvatarError("Could not read that picture.");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setAvatarError("Could not read that picture.");
    };
    image.src = objectUrl;
  };

  const submit = async () => {
    if (!role) return;
    setMessage(null);
    setTermsError(null);
    const fieldErrors =
      role === "provider"
        ? providerAccountFieldErrors(draft)
        : signupFieldErrors(draft, kind, phoneCountry, resume);
    if (Object.keys(fieldErrors).length > 0) {
      const first = SIGNUP_FOCUS_ORDER.find((field) => fieldErrors[field]);
      if (first) jumpToField(first);
      else setShowErrors(true);
      return;
    }
    if (role === "provider" && steps.includes("profile") && avatarIssue) {
      jumpToField("avatar");
      setShowErrors(true);
      return;
    }
    if (!agreed) {
      setTermsError(TERMS_REQUIRED);
      return;
    }
    const payload =
      role === "provider"
        ? { name: draft.name.trim(), email: draft.email.trim(), password: draft.password, role: "provider" as const }
        : buildSignupPayload(draft, kind, phoneCountry, resume, avatar);
    if (!payload) return;
    setLoading(true);
    try {
      const result = await signUp(payload);
      setOtpPending(true);
      startCooldown(result.retryAfterSeconds);
      setMessage({
        type: "success",
        text: "Account created. Enter the OTP sent to your email to verify it.",
      });
      setLoading(false);
      scrollTop();
    } catch (err) {
      const apiError = err as ApiError;
      const fields = (apiError.fields ?? {}) as Partial<Record<SignupErrorField, string>>;
      setServerErrors(fields);
      setMessage({
        type: "error",
        text: apiError.message ?? "Something went wrong. Try again.",
      });
      const first = Object.keys(fields)[0] as SignupErrorField | undefined;
      if (first) jumpToField(first);
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (otpPending) {
      void verifyOtp();
      return;
    }
    goNext();
  };

  const applyGoogleResult = (credential: string, result: GoogleAuthResult) => {
    if (result.outcome.status === "session" && result.user) {
      onEnter(result.user.role);
      return;
    }
    if (result.outcome.status === "link") {
      setGoogleFlow({ kind: "link", credential, email: result.outcome.email });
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
      scrollTop();
      return;
    }
    if (result.outcome.status === "invalid") {
      setMessage({ type: "error", text: result.outcome.message });
    }
  };

  const beginGoogle = () => {
    if (googleLock.current || loading || (role !== "customer" && role !== "provider")) return false;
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
      applyGoogleResult(
        credential,
        role === "provider"
          ? await signInWithGoogleProvider(credential)
          : await signInWithGoogle(credential),
      );
    } catch (err) {
      const apiError = err as ApiError;
      setMessage({ type: "error", text: apiError.message ?? "Google sign-in failed." });
    } finally {
      endGoogle();
    }
  };

  const linkGoogleWithPassword = async () => {
    if (googleFlow?.kind !== "link" || googleLock.current || loading) return;
    if (!linkPassword) {
      setMessage({ type: "error", text: "Password is required." });
      return;
    }
    if (!beginGoogle()) return;
    try {
      applyGoogleResult(
        googleFlow.credential,
        await continueGoogleLink({ credential: googleFlow.credential, password: linkPassword }),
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

  const verifyOtp = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      setOtpError("Enter the 6-digit OTP.");
      return;
    }
    setOtpError(null);
    if (googleFlow?.kind === "verify" && googleFlow.channel === "link") {
      if (!beginGoogle()) return;
      setLoading(true);
      try {
        applyGoogleResult(
          googleFlow.credential,
          await continueGoogleLink({ credential: googleFlow.credential, otp: otp.trim() }),
        );
      } catch (err) {
        setOtpError(otpErrorText(err as ApiError));
      } finally {
        endGoogle();
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    try {
      const email = googleFlow?.kind === "verify" ? googleFlow.email || draft.email.trim() : draft.email.trim();
      const user = await verifyEmailOtp({ email, otp: otp.trim() });
      onEnter(user.role);
    } catch (err) {
      setOtpError(otpErrorText(err as ApiError));
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending || googleLock.current) return;
    if (googleFlow?.kind !== "verify" && !draft.email.trim()) return;
    googleLock.current = true;
    setResending(true);
    setOtpError(null);
    try {
      if (googleFlow?.kind === "verify" && googleFlow.channel === "link") {
        applyGoogleResult(
          googleFlow.credential,
          await continueGoogleLink({ credential: googleFlow.credential, sendOtp: true }),
        );
        return;
      }
      const result = await resendEmailOtp({
        email: googleFlow?.kind === "verify" ? googleFlow.email || draft.email.trim() : draft.email.trim(),
        purpose: "verify",
      });
      startCooldown(result.retryAfterSeconds);
      setOtp("");
      setMessage({ type: "success", text: "A new OTP was sent to your email." });
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.status === 429) startCooldown(apiError.retryAfterSeconds ?? 45);
      setOtpError(otpErrorText(apiError));
    } finally {
      googleLock.current = false;
      setResending(false);
    }
  };

  if (otpPending) {
    return (
      <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verify your email"
          className="custom-scrollbar max-h-[92vh] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-[#E4E5E7] bg-white p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.3)] sm:p-8"
        >
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FDE9EA] text-[#E11D25]">
            <Check size={22} strokeWidth={2.5} />
          </span>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#222325]">
            Verify your email
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#62646A]">
            We sent a 6-digit code to{" "}
            <span className="font-semibold text-[#222325]">
              {(googleFlow?.kind === "verify" && googleFlow.email) || draft.email}
            </span>
          </p>
          <form onSubmit={handleSubmit} noValidate className="mt-6 text-left">
            <label className="block">
              <span className={labelClass}>OTP Code</span>
              <input
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                placeholder="000000"
                onChange={(event) => {
                  setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setOtpError(null);
                }}
                className={`${controlClass(otpError ?? undefined)} text-center text-[20px] font-semibold tracking-[0.4em]`}
                autoFocus
              />
              <FieldError message={otpError ?? undefined} />
            </label>
            {message ? (
              <p
                role={message.type === "error" ? "alert" : "status"}
                className={`mt-3 rounded-xl px-3.5 py-2.5 text-[12.5px] ${
                  message.type === "error"
                    ? "border border-red-100 bg-red-50 text-red-700"
                    : "border border-emerald-100 bg-emerald-50 text-emerald-800"
                }`}
              >
                {message.text}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={loading || otp.trim().length !== 6}
              className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[#222325] text-[14px] font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-[#D5D5D9] disabled:text-[#8A8A90]"
            >
              {loading ? "Verifying…" : "Verify OTP"}
            </button>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="mt-2 h-10 w-full text-[12.5px] font-medium text-[#62646A] transition hover:text-[#222325] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
            >
              {resending
                ? "Sending a new OTP…"
                : cooldown > 0
                  ? `Resend OTP in ${cooldown}s`
                  : "Resend OTP"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // The signup view: Google, or an email form that opens in a modal.
  if (!emailOpen) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-6 py-8 sm:px-8" data-testid="signup-options">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#E11D25]">
          Join ShareWork
        </p>
        <h1 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-[#222325]">
          Create your provider account
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#62646A]">
          Use Google or your email. You can add your services right after verifying your email.
        </p>

        <div className="mt-6 space-y-3">
          <GoogleSignInButton disabled={googleBusy || loading} onCredential={handleGoogleCredential} />
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-[#EDEDEF]" />
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#A0A0A5]">or</span>
            <span className="h-px flex-1 bg-[#EDEDEF]" />
          </div>
          <button
            type="button"
            data-testid="continue-with-email"
            onClick={() => {
              setMessage(null);
              setShowErrors(false);
              setEmailOpen(true);
              scrollTop();
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#222325] text-[14px] font-semibold text-white transition hover:bg-black"
          >
            <Mail size={16} />
            Continue with email
          </button>
        </div>

        {googleFlow?.kind === "link" ? (
          <div className="mt-4 space-y-2 rounded-2xl border border-[#E4E5E7] bg-[#FAFAFA] p-4 text-left">
            <p className="text-[12px] leading-relaxed text-[#62646A]">
              This email already has a ShareWork account. Enter its password to link Google, or
              email yourself a code.
            </p>
            <input
              type="password"
              value={linkPassword}
              autoComplete="current-password"
              placeholder="Existing password"
              onChange={(event) => setLinkPassword(event.target.value)}
              className={inputClass}
            />
            <button
              type="button"
              disabled={googleBusy || loading}
              onClick={linkGoogleWithPassword}
              className="flex h-11 w-full items-center justify-center rounded-full border border-[#222325] text-[13px] font-semibold text-[#222325] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
            >
              {googleBusy ? "Linking..." : "Link Google with this password"}
            </button>
            <button
              type="button"
              disabled={googleBusy || loading}
              onClick={sendGoogleLinkCode}
              className="h-9 w-full text-[12.5px] font-medium text-[#62646A] transition hover:text-[#222325] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
            >
              Email me a code
            </button>
          </div>
        ) : null}

        {message ? (
          <p
            role={message.type === "error" ? "alert" : "status"}
            className={`mt-4 rounded-xl px-3.5 py-2.5 text-[12.5px] ${
              message.type === "error"
                ? "border border-red-100 bg-red-50 text-red-700"
                : "border border-emerald-100 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message.text}
          </p>
        ) : null}

        <p className="mt-6 text-center text-[13px] text-[#62646A]">
          Already have an account?{" "}
          <button
            type="button"
            onClick={() => onSwitchToLogin("", "provider")}
            className="font-semibold text-[#222325] underline underline-offset-2"
          >
            Sign in
          </button>
        </p>
      </div>
    );
  }

  const heading = (() => {
    if (step === "basic") {
      return role === "provider"
        ? {
            title: "Tell us about you",
            subtitle: "Your details stay private until you choose to share them.",
          }
        : {
            title: "Let's start with the basics",
            subtitle: "We only need a few details to set up your customer account.",
          };
    }
    if (step === "account") {
      return role === "provider"
        ? {
            title: "Your account details",
            subtitle: "Create the password you will use to sign in. We email a 6-digit OTP to verify the address.",
          }
        : {
            title: "Secure your account",
            subtitle: "Create a password you'll use to sign in to ShareWork.",
          };
    }
    if (step === "categories") {
      return {
        title: "Choose your service",
        subtitle: "Choose the service you're qualified to provide.",
      };
    }
    if (step === "profile") {
      return {
        title: "Build your professional profile",
        subtitle: "This is what customers see first. Keep it specific and honest.",
      };
    }
    if (step === "credentials") {
      return {
        title: "Experience & credentials",
        subtitle: "Add your certifications and education. You can add more later.",
      };
    }
    if (step === "pricing") {
      return requirements.isTalent
        ? {
            title: "Your availability",
            subtitle: "Hire Tech Talent profiles show these hiring details to customers.",
          }
        : {
            title: "How do you charge?",
            subtitle: "Pick the engagement model customers can book you through.",
          };
    }
    return {
      title: "Review and create",
      subtitle: "Check everything below. You can edit any section before creating your account.",
    };
  })();

  const wizardBody = (
    <div className="mx-auto w-full max-w-[760px]">
      <StepHeading title={heading.title} subtitle={heading.subtitle} />

      <form ref={formRef} onSubmit={handleSubmit} noValidate>
        {step === "basic" ? (
          <div className="max-w-[560px] space-y-4">
            {role === "customer" ? (
              <div className="space-y-3">
                <GoogleSignInButton disabled={googleBusy || loading} onCredential={handleGoogleCredential} />
                {googleFlow?.kind === "link" ? (
                  <div className="space-y-2 rounded-2xl border border-[#E4E5E7] bg-[#FAFAFA] p-4">
                    <label className="block">
                      <span className={labelClass}>Existing password</span>
                      <input
                        type="password"
                        value={linkPassword}
                        autoComplete="current-password"
                        onChange={(event) => setLinkPassword(event.target.value)}
                        className={inputClass}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={googleBusy || loading}
                      onClick={linkGoogleWithPassword}
                      className="flex h-11 w-full items-center justify-center rounded-full border border-[#222325] text-[13px] font-semibold text-[#222325] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
                    >
                      {googleBusy ? "Linking…" : "Link Google with this password"}
                    </button>
                    <button
                      type="button"
                      disabled={googleBusy || loading}
                      onClick={sendGoogleLinkCode}
                      className="h-10 w-full text-[13px] font-medium text-[#62646A] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
                    >
                      Email me a code
                    </button>
                  </div>
                ) : null}
                <p className="text-center text-[12px] text-[#929292]">or continue with email</p>
              </div>
            ) : null}
            <label className="block">
              <span className={labelClass}>Full name</span>
              <input
                name="name"
                value={draft.name}
                placeholder="Aarav Sharma"
                autoComplete="name"
                onBlur={() => touch("name")}
                onChange={(event) => setField("name")(event.target.value)}
                className={controlClass(stepErrors.name)}
                aria-invalid={stepErrors.name ? true : undefined}
              />
              <FieldError message={stepErrors.name} />
            </label>
            <label className="block">
              <span className={labelClass}>Email address</span>
              <input
                name="email"
                type="email"
                value={draft.email}
                placeholder="you@email.com"
                autoComplete="email"
                onBlur={() => touch("email")}
                onChange={(event) => setField("email")(event.target.value)}
                className={controlClass(stepErrors.email)}
                aria-invalid={stepErrors.email ? true : undefined}
              />
              <FieldError message={stepErrors.email} />
            </label>
            <label className="block">
              <span className={labelClass}>Phone number</span>
              <PhoneField
                country={phoneCountry}
                onCountry={setPhoneCountry}
                value={draft.phone}
                onValue={setField("phone")}
                onBlur={() => touch("phone")}
                error={stepErrors.phone}
              />
            </label>
            {role === "provider" ? (
              <label className="block">
                <span className={labelClass}>Location</span>
                <input
                  name="location"
                  value={draft.location}
                  placeholder="Mumbai, India"
                  autoComplete="address-level2"
                  onBlur={() => touch("location")}
                  onChange={(event) => setField("location")(event.target.value)}
                  className={controlClass(stepErrors.location)}
                  aria-invalid={stepErrors.location ? true : undefined}
                />
                <FieldError message={stepErrors.location} />
              </label>
            ) : null}
          </div>
        ) : null}

        {step === "categories" ? (
          <ServiceCategoriesStep
            selected={categories}
            subCategories={draft.subCategories}
            errors={{ category: stepErrors.category, subCategories: stepErrors.subCategories }}
            onToggle={toggleCategory}
            onToggleSub={toggleSub}
            onAddSub={addSub}
          />
        ) : null}

        {step === "profile" ? (
          <div className="space-y-5">
            <div>
              <AvatarUploader
                imageUrl={avatar?.previewUrl ?? null}
                fileName={avatar?.fileName ?? null}
                required
                error={avatarError ?? stepErrors.avatar ?? null}
                hint="Customers see this on your profile. JPG, PNG or WebP up to 5 MB."
                onFile={handleAvatar}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Professional title</span>
                <input
                  name="title"
                  value={draft.title}
                  placeholder="Full-Stack React Developer"
                  maxLength={80}
                  onBlur={() => touch("title")}
                  onChange={(event) => setField("title")(event.target.value)}
                  className={controlClass(stepErrors.title)}
                  aria-invalid={stepErrors.title ? true : undefined}
                />
                <FieldError message={stepErrors.title} />
              </label>
              <label className="block">
                <span className={labelClass}>Years of experience</span>
                <input
                  value={draft.yearsOfExperience}
                  placeholder="e.g. 4"
                  inputMode="numeric"
                  onBlur={() => touch("yearsOfExperience")}
                  onChange={(event) =>
                    setField("yearsOfExperience")(event.target.value.replace(/\D/g, "").slice(0, 2))
                  }
                  className={controlClass(stepErrors.yearsOfExperience)}
                  aria-invalid={stepErrors.yearsOfExperience ? true : undefined}
                />
                <FieldError message={stepErrors.yearsOfExperience} />
              </label>
            </div>

            <label className="block">
              <span className={labelClass}>Bio / About you</span>
              <textarea
                name="bio"
                value={draft.bio}
                placeholder="What you build, who you build it for, and what you're known for."
                rows={4}
                maxLength={1000}
                onBlur={() => touch("bio")}
                onChange={(event) => setField("bio")(event.target.value)}
                className={`w-full resize-none rounded-xl border bg-white px-4 py-3 text-[14px] text-[#222325] outline-none placeholder:text-[#A0A0A5] transition focus:border-[#222325] focus:ring-2 focus:ring-[#222325]/5 ${
                  stepErrors.bio ? "border-red-500" : "border-[#E4E5E7]"
                }`}
                aria-invalid={stepErrors.bio ? true : undefined}
              />
              <FieldError message={stepErrors.bio} />
            </label>

            <div>
              <span className={labelClass}>Skills</span>
              <div
                className={`rounded-xl border bg-white p-3 transition ${
                  stepErrors.skills ? "border-red-500" : "border-[#E4E5E7] focus-within:border-[#222325]"
                }`}
              >
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F6] px-2.5 py-1 text-[12px] font-medium text-[#222325]"
                    >
                      {skill}
                      <button
                        type="button"
                        aria-label={`Remove ${skill}`}
                        onClick={() => removeSkill(skill)}
                        className="text-[#929292] transition hover:text-red-600"
                      >
                        <X size={11} strokeWidth={2.5} />
                      </button>
                    </span>
                  ))}
                  <input
                    value={skillInput}
                    onChange={(event) => setSkillInput(event.target.value)}
                    onBlur={() => {
                      if (skillInput.trim()) addSkill(skillInput);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        addSkill(skillInput);
                      }
                    }}
                    placeholder={skills.length ? "Add another skill" : "React, Figma, Node.js…"}
                    className="min-w-[140px] flex-1 bg-transparent px-1 py-1 text-[13.5px] text-[#222325] outline-none placeholder:text-[#A0A0A5]"
                  />
                </div>
              </div>
              <span className={hintClass}>Press Enter or comma to add · up to 15 skills</span>
              <FieldError message={stepErrors.skills} />
            </div>

            {requirements.requiresPortfolio || requirements.requiresGithub ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {requirements.requiresPortfolio ? (
                  <label className="block">
                    <span className={labelClass}>Portfolio URL</span>
                    <input
                      name="portfolioUrl"
                      value={draft.portfolioUrl}
                      placeholder="https://your-portfolio.com"
                      onBlur={() => touch("portfolioUrl")}
                      onChange={(event) => setField("portfolioUrl")(event.target.value)}
                      className={controlClass(stepErrors.portfolioUrl)}
                      aria-invalid={stepErrors.portfolioUrl ? true : undefined}
                    />
                    <FieldError message={stepErrors.portfolioUrl} />
                  </label>
                ) : null}
                {requirements.requiresGithub ? (
                  <label className="block">
                    <span className={labelClass}>GitHub URL</span>
                    <input
                      name="githubUrl"
                      value={draft.githubUrl}
                      placeholder="https://github.com/you"
                      onBlur={() => touch("githubUrl")}
                      onChange={(event) => setField("githubUrl")(event.target.value)}
                      className={controlClass(stepErrors.githubUrl)}
                      aria-invalid={stepErrors.githubUrl ? true : undefined}
                    />
                    <FieldError message={stepErrors.githubUrl} />
                  </label>
                ) : null}
              </div>
            ) : (
              <p className="text-[11.5px] leading-snug text-[#929292]">
                These services are judged on delivery, so no portfolio or code link is required.
              </p>
            )}
          </div>
        ) : null}

        {step === "credentials" ? (
          <CredentialsStep
            draft={draft}
            errors={stepErrors}
            isTalent={requirements.isTalent}
            resume={resume}
            resumeError={resumeError}
            onPatch={patch}
            onResume={handleResume}
          />
        ) : null}

        {step === "pricing" ? (
          requirements.isTalent ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className={labelClass}>Employment preference</span>
                  <select
                    value={draft.employmentPreference}
                    onBlur={() => touch("employmentPreference")}
                    onChange={(event) => setField("employmentPreference")(event.target.value)}
                    className={`${controlClass(stepErrors.employmentPreference)} cursor-pointer appearance-none`}
                  >
                    <option value="">Select preference</option>
                    {TALENT_EMPLOYMENT_PREFERENCES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                  <FieldError message={stepErrors.employmentPreference} />
                </label>
                <label className="block">
                  <span className={labelClass}>Availability</span>
                  <select
                    value={draft.availabilityStatus}
                    onBlur={() => touch("availabilityStatus")}
                    onChange={(event) => setField("availabilityStatus")(event.target.value)}
                    className={`${controlClass(stepErrors.availabilityStatus)} cursor-pointer appearance-none`}
                  >
                    <option value="">Select availability</option>
                    {TALENT_AVAILABILITY_STATUSES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                  <FieldError message={stepErrors.availabilityStatus} />
                </label>
                <label className="block">
                  <span className={labelClass}>Expected salary (₹/month)</span>
                  <input
                    value={draft.expectedSalary}
                    placeholder="e.g. 1200000"
                    inputMode="numeric"
                    onBlur={() => touch("expectedSalary")}
                    onChange={(event) =>
                      setField("expectedSalary")(event.target.value.replace(/\D/g, ""))
                    }
                    className={controlClass(stepErrors.expectedSalary)}
                  />
                  <FieldError message={stepErrors.expectedSalary} />
                </label>
              </div>

              <div className="rounded-2xl border border-[#E4E5E7] bg-white p-4 sm:p-5">
                <h3 className="text-[14px] font-bold text-[#222325]">Work experience</h3>
                <p className="mt-0.5 text-[11.5px] text-[#62646A]">
                  Add at least one previous role. Keep each entry short.
                </p>
                <div className="mt-3 space-y-3">
                  {draft.experience.map((item, index) => (
                    <div key={index} className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-3">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_120px]">
                        <input
                          value={item.role}
                          onChange={(event) =>
                            patch({
                              experience: draft.experience.map((row, i) =>
                                i === index ? { ...row, role: event.target.value } : row,
                              ),
                            })
                          }
                          placeholder="Role / job title"
                          maxLength={120}
                          className={inputClass}
                        />
                        <input
                          value={item.company}
                          onChange={(event) =>
                            patch({
                              experience: draft.experience.map((row, i) =>
                                i === index ? { ...row, company: event.target.value } : row,
                              ),
                            })
                          }
                          placeholder="Company"
                          maxLength={120}
                          className={inputClass}
                        />
                        <input
                          value={item.period}
                          onChange={(event) =>
                            patch({
                              experience: draft.experience.map((row, i) =>
                                i === index ? { ...row, period: event.target.value } : row,
                              ),
                            })
                          }
                          placeholder="2021 - Present"
                          maxLength={60}
                          className={inputClass}
                        />
                      </div>
                      <textarea
                        value={item.description}
                        onChange={(event) =>
                          patch({
                            experience: draft.experience.map((row, i) =>
                              i === index ? { ...row, description: event.target.value } : row,
                            ),
                          })
                        }
                        rows={2}
                        maxLength={500}
                        placeholder="What you worked on"
                        className="mt-2 w-full resize-none rounded-xl border border-[#E4E5E7] bg-white px-3.5 py-2.5 text-[13px] outline-none focus:border-[#222325]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patch({ experience: draft.experience.filter((_, i) => i !== index) })
                        }
                        className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#929292] transition hover:text-red-600"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  ))}
                </div>
                {draft.experience.length < 10 ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        experience: [
                          ...draft.experience,
                          { role: "", company: "", period: "", description: "" },
                        ],
                      })
                    }
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#C9C9CF] px-3.5 py-2 text-[12px] font-semibold text-[#222325] transition hover:border-[#222325] hover:bg-[#F5F5F6]"
                  >
                    <Plus size={13} /> Add experience
                  </button>
                ) : null}
                <FieldError message={stepErrors.experience} />
              </div>
            </div>
          ) : (
            <div className="max-w-[600px]">
              {categoryUsesHourlyPricing(draft.categories[0] ?? draft.category) ? (
                <>
                  <p className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] px-4 py-3 text-[12px] leading-relaxed text-[#62646A]">
                    Hourly Tech Talent is billed at your own hourly rate. There is no
                    fixed project price for this category.
                  </p>
                  <label className="mt-5 block max-w-[280px]">
                    <span className={labelClass}>Hourly rate (₹)</span>
                    <input
                      value={draft.hourlyRate}
                      placeholder="e.g. 800"
                      inputMode="decimal"
                      onBlur={() => touch("hourlyRate")}
                      onChange={(event) =>
                        setField("hourlyRate")(event.target.value.replace(/[^\d.]/g, ""))
                      }
                      className={controlClass(stepErrors.hourlyRate)}
                    />
                    <span className={hintClass}>Minimum ₹99 per hour</span>
                    <FieldError message={stepErrors.hourlyRate} />
                  </label>
                </>
              ) : (
                <p className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] px-4 py-3 text-[12px] leading-relaxed text-[#62646A]">
                  Your category has a fixed starting price. No hourly pricing is needed.
                  You can add packages after signup.
                </p>
              )}
            </div>
          )
        ) : null}

        {step === "account" ? (
          <div className={role === "provider" ? "space-y-6" : "max-w-[560px] space-y-4"}>
            <div className="max-w-[560px] space-y-4">
              {role === "provider" ? (
                <>
                  <label className="block">
                    <span className={labelClass}>Full name</span>
                    <input
                      name="name"
                      value={draft.name}
                      autoComplete="name"
                      onBlur={() => touch("name")}
                      onChange={(event) => setField("name")(event.target.value)}
                      className={controlClass(stepErrors.name)}
                      aria-invalid={stepErrors.name ? true : undefined}
                    />
                    <FieldError message={stepErrors.name} />
                  </label>
                  <label className="block">
                    <span className={labelClass}>Email</span>
                    <input
                      name="email"
                      type="email"
                      value={draft.email}
                      autoComplete="email"
                      onBlur={() => touch("email")}
                      onChange={(event) => setField("email")(event.target.value)}
                      className={controlClass(stepErrors.email)}
                      aria-invalid={stepErrors.email ? true : undefined}
                    />
                    <FieldError message={stepErrors.email} />
                  </label>
                </>
              ) : null}
              <label className="block">
                <span className={labelClass}>Password</span>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={draft.password}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    onBlur={() => touch("password")}
                    onChange={(event) => setField("password")(event.target.value)}
                    className={`${controlClass(stepErrors.password)} pr-12`}
                    aria-invalid={stepErrors.password ? true : undefined}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#929292] transition hover:text-[#222325]"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <span className={hintClass}>{PASSWORD_GUIDANCE}</span>
                <FieldError message={stepErrors.password} />
              </label>
              <label className="block">
                <span className={labelClass}>Confirm password</span>
                <input
                  name="confirm"
                  type={showPassword ? "text" : "password"}
                  value={draft.confirm}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  onBlur={() => touch("confirm")}
                  onChange={(event) => setField("confirm")(event.target.value)}
                  className={controlClass(stepErrors.confirm)}
                  aria-invalid={stepErrors.confirm ? true : undefined}
                />
                <FieldError message={stepErrors.confirm} />
              </label>
            </div>
          </div>
        ) : null}

        {step === "review" ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#E4E5E7] bg-[#FAFAFA] p-4 sm:p-5">
              <ReviewGroup title="Basic information" onEdit={() => jumpTo("basic")}>
                <ReviewRow label="Name" value={draft.name} />
                <ReviewRow label="Email" value={draft.email} />
                <ReviewRow label="Phone" value={draft.phone} />
              </ReviewGroup>
              <ReviewGroup title="Account" onEdit={() => jumpTo("account")}>
                <ReviewRow label="Account type" value="Customer" />
                <ReviewRow label="Password" value="••••••••" />
              </ReviewGroup>
            </div>
            {!ready ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-800">
                Some details still need attention. Use Edit above to fix them.
              </p>
            ) : null}
          </div>
        ) : null}

        {message ? (
          <p
            role={message.type === "error" ? "alert" : "status"}
            className={`mt-5 rounded-xl px-4 py-2.5 text-[12.5px] ${
              message.type === "error"
                ? "border border-red-100 bg-red-50 text-red-700"
                : "border border-emerald-100 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message.text}
          </p>
        ) : null}

        {isLastStep ? (
          <div className="mt-6">
            <label className="flex items-start gap-2.5">
              <input
                id="signup-terms"
                type="checkbox"
                checked={agreed}
                onChange={(event) => {
                  setAgreed(event.target.checked);
                  setTermsError(null);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C9C9CF] text-[#222325] focus:ring-[#222325]"
              />
              <span className="min-w-0 text-[12px] leading-relaxed text-[#62646A]">
                <label htmlFor="signup-terms" className="cursor-pointer">
                  I agree to the{" "}
                </label>
                <Link href="/terms" rel="noreferrer" className="font-medium text-[#222325] underline underline-offset-2">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/privacy" rel="noreferrer" className="font-medium text-[#222325] underline underline-offset-2">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            <FieldError message={termsError ?? undefined} />
          </div>
        ) : null}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#EFEFF1] pt-5">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#62646A] transition hover:bg-[#F5F5F6] hover:text-[#222325]"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <button
            type="submit"
            disabled={loading || (isLastStep && !agreed)}
            className="inline-flex h-12 min-w-[150px] items-center justify-center gap-2 rounded-full bg-[#222325] px-6 text-[14px] font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-[#D5D5D9] disabled:text-[#8A8A90]"
          >
            {loading
              ? "Creating account…"
              : isLastStep
                ? role === "provider"
                  ? "Create Provider Account"
                  : "Create Account"
                : "Continue"}
            {!loading && !isLastStep ? <ArrowRight size={16} /> : null}
          </button>
        </div>
      </form>

      <p className="mt-6 text-center text-[13px] text-[#62646A]">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => onSwitchToLogin(draft.email, role)}
          className="font-semibold text-[#222325] underline underline-offset-2"
        >
          Sign In
        </button>
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create your provider account"
        className="relative flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-[#E4E5E7] bg-white shadow-[0_24px_70px_rgba(0,0,0,0.3)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EEEEEF] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold tracking-tight text-[#222325]">
              Continue with email
            </h2>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#929292]">
              We will email you a 6-digit OTP to verify your account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEmailOpen(false)}
            aria-label="Close email signup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] bg-[#F5F5F6] text-[#62646A] transition hover:bg-[#EFEFEF] hover:text-[#222325]"
          >
            <X size={15} />
          </button>
        </div>
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {wizardBody}
        </div>
      </div>
    </div>
  );
}
