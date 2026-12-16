const ACCESS_KEY = "sw_admin_access_token";
const REFRESH_KEY = "sw_admin_refresh_token";
const COOKIE_NAME = "sw_admin_token";

const configuredApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim().replace(/\/$/, "");
const API_BASE = configuredApiBase || (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "");

if (!API_BASE) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL is required for a production build.");
}

function isLocalHostname(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function assertPublicPageUsesPublicApi() {
  if (typeof window === "undefined") return;
  if (isLocalHostname(window.location.hostname)) return;
  let apiHost = "";
  try {
    apiHost = new URL(API_BASE).hostname;
  } catch {
    throw new Error("The API address is not a valid URL.");
  }
  if (isLocalHostname(apiHost)) {
    throw new Error("This site is still configured to call a local API. Set NEXT_PUBLIC_API_BASE_URL to the public API origin and rebuild.");
  }
}

export function getApiBaseUrl() {
  assertPublicPageUsesPublicApi();
  return API_BASE;
}

export function getAccessToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(REFRESH_KEY);
}

// Reads the `exp` claim (seconds since epoch) from a JWT, if it is one.
function tokenExpirySeconds(token) {
  try {
    const payload = token?.split(".")?.[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded));
    const seconds = Math.ceil(Number(exp) - Date.now() / 1000);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
}

function writeAdminCookie(token, refreshToken) {
  if (typeof document === "undefined") return;
  // The middleware gate only checks cookie presence. Keep the cookie alive
  // for as long as the stored tokens remain usable (refresh, then access),
  // so closing the browser does not drop the cookie while localStorage
  // still holds valid tokens — that desync is what made /dashboard bounce
  // back to /login forever.
  const maxAge = tokenExpirySeconds(refreshToken) ?? tokenExpirySeconds(token);
  const expiry = maxAge ? `; Max-Age=${maxAge}` : "";
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; SameSite=Lax${expiry}`;
}

function clearAdminCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0`;
}

export function setTokens(accessToken, refreshToken) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_KEY, refreshToken);
  }
  writeAdminCookie(accessToken, refreshToken);
}

/**
 * Re-writes the `sw_admin_token` cookie from the tokens in localStorage
 * (or clears it when there is no access token). localStorage survives a
 * browser restart while a session cookie does not, so any page that is
 * about to hand the user to a middleware-protected route must call this
 * first — otherwise the route redirects back to it in a loop.
 */
export function syncAdminCookie() {
  if (typeof window === "undefined") return;
  const token = getAccessToken();
  if (token) {
    writeAdminCookie(token, getRefreshToken());
  } else {
    clearAdminCookie();
  }
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  clearAdminCookie();
}

export class ApiError extends Error {
  constructor(message, status = 500, retryAfterSeconds, fields) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.fields = fields;
  }
}

function fieldsFromDetails(details) {
  if (!Array.isArray(details)) return undefined;
  const fields = {};
  for (const item of details) {
    if (item && typeof item === "object" && "path" in item && "message" in item) {
      const path = String(item.path ?? "");
      const message = String(item.message ?? "");
      if (path && message && !fields[path]) fields[path] = message;
    }
  }
  return Object.keys(fields).length ? fields : undefined;
}

function retryAfterFromDetails(details) {
  if (!details || typeof details !== "object" || Array.isArray(details)) return undefined;
  const value = Number(details.retryAfterSeconds);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.ceil(value);
}

function apiUrl(path) {
  assertPublicPageUsesPublicApi();
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  try {
    const res = await fetch(apiUrl("/api/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.token) {
      clearTokens();
      return false;
    }
    setTokens(data.token, data.refreshToken ?? refreshToken);
    return true;
  } catch {
    clearTokens();
    return false;
  }
}

function shouldAttemptRefresh(path, status) {
  if (status !== 401) return false;
  return (
    !path.includes("/api/auth/login") &&
    !path.includes("/api/auth/refresh") &&
    !path.includes("/api/auth/forgot-password") &&
    !path.includes("/api/auth/reset-password") &&
    !path.includes("/api/auth/verify-otp") &&
    !path.includes("/api/auth/resend-otp")
  );
}

/** Client HTTP goes to sharework-backend. */
export async function api(path, init = {}, retry = true) {
  const headers = new Headers(init.headers);
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (isForm) {
    // Let the browser set the multipart boundary.
    headers.delete("Content-Type");
  } else if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(apiUrl(path), { ...init, headers });
  const data = await res.json().catch(() => null);

  if (retry && shouldAttemptRefresh(path, res.status)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return api(path, init, false);
    }
  }

  if (!res.ok) {
    throw new ApiError(
      data?.message ?? `Request failed (${res.status})`,
      res.status,
      retryAfterFromDetails(data?.details),
      fieldsFromDetails(data?.details),
    );
  }

  return data;
}
