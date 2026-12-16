import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com']);
const INVALID_GOOGLE = 'Invalid email or password.';

let tokenVerifier = null;

const defaultTokenVerifier = async (credential, clientId) => {
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  return ticket.getPayload();
};

/** Tests replace Google certificate fetches. Production uses OAuth2Client.verifyIdToken. */
export const setGoogleIdTokenVerifier = (verifier) => {
  tokenVerifier = verifier;
};

export const resetGoogleIdTokenVerifier = () => {
  tokenVerifier = null;
};

const unauthorized = () => new AppError(INVALID_GOOGLE, HTTP_STATUS.UNAUTHORIZED);

/**
 * Gmail and googlemail are authoritative. Workspace is authoritative only when
 * the signed hd claim is present and equals the email domain.
 */
export const googleEmailAuthority = (email, hdClaim) => {
  const domain = String(email).slice(String(email).lastIndexOf('@') + 1).toLowerCase();
  const hd = typeof hdClaim === 'string' ? hdClaim.trim().toLowerCase() : '';
  const workspace = Boolean(hd) && hd !== '*' && hd === domain;
  return {
    domain,
    authoritative: GMAIL_DOMAINS.has(domain) || workspace,
  };
};

export const verifyGoogleCredential = async (credential) => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google sign-in is unavailable', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }

  let payload;
  try {
    const verify = tokenVerifier ?? defaultTokenVerifier;
    payload = await verify(credential, env.GOOGLE_CLIENT_ID);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw unauthorized();
  }

  if (!payload || typeof payload !== 'object') {
    throw unauthorized();
  }

  if (!GOOGLE_ISSUERS.has(payload.iss)) {
    throw unauthorized();
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(env.GOOGLE_CLIENT_ID)) {
    throw unauthorized();
  }

  const exp = Number(payload.exp);
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) {
    throw unauthorized();
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!sub) {
    throw unauthorized();
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email.includes('@')) {
    throw unauthorized();
  }

  if (payload.email_verified !== true) {
    throw unauthorized();
  }

  return {
    ...payload,
    sub,
    email,
  };
};
