export type GoogleApiPayload = {
  user?: { email?: string };
  token?: string;
  refreshToken?: string;
  message?: string;
  requiresVerification?: boolean;
  linkRequired?: boolean;
  email?: string;
  retryAfterSeconds?: number;
};

export type GoogleAuthOutcome =
  | { status: "session" }
  | { status: "link"; email: string }
  | {
      status: "verify";
      email: string;
      channel: "account" | "link";
      retryAfterSeconds?: number;
      message?: string;
    }
  | { status: "invalid"; message: string };

/** Maps a Google auth response onto the existing session, OTP, or link step. */
export function interpretGooglePayload(
  data: GoogleApiPayload,
  channel: "account" | "link",
): GoogleAuthOutcome {
  if (data.token && data.user) {
    return { status: "session" };
  }
  if (data.linkRequired) {
    return { status: "link", email: data.email || data.user?.email || "" };
  }
  if (data.requiresVerification) {
    return {
      status: "verify",
      email: data.user?.email || data.email || "",
      channel,
      retryAfterSeconds: data.retryAfterSeconds,
      message: data.message,
    };
  }
  return {
    status: "invalid",
    message: data.message || "Google sign-in could not be completed.",
  };
}
