import crypto from 'node:crypto';
import { env } from '../config/env.js';

const REQUEST_TIMEOUT_MS = 15000;
export const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export class RazorpayRequestError extends Error {
  constructor(status, code, description = '') {
    super('Razorpay request failed');
    this.name = 'RazorpayRequestError';
    this.status = status;
    this.code = code || '';
    this.description = description || '';
  }
}

const safeCode = (value) => {
  const code = String(value ?? '');
  return /^[a-z0-9_]{1,80}$/i.test(code) ? code : '';
};

const readPayload = async (response) => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const selectRazorpayTarget = (config = env) => {
  const mode = config.RAZORPAY_MODE;
  if (mode !== 'test' && mode !== 'live') {
    throw new RazorpayRequestError(500, 'environment_rejected');
  }
  const keyId = config.RAZORPAY_KEY_ID || '';
  const keySecret = config.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) {
    throw new RazorpayRequestError(500, 'credentials_unavailable');
  }
  const expectedPrefix = mode === 'live' ? 'rzp_live_' : 'rzp_test_';
  if (!keyId.startsWith(expectedPrefix)) {
    throw new RazorpayRequestError(500, 'key_mode_mismatch');
  }
  return { mode, keyId, keySecret, webhookSecret: config.RAZORPAY_WEBHOOK_SECRET || '' };
};

const authHeader = (target) => {
  const token = Buffer.from(`${target.keyId}:${target.keySecret}`).toString('base64');
  return `Basic ${token}`;
};

export const razorpayRequest = async (method, path, { body } = {}) => {
  const target = selectRazorpayTarget(env);
  const headers = {
    accept: 'application/json',
    authorization: authHeader(target),
  };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${RAZORPAY_API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await readPayload(response);
    if (!response.ok) {
      const code = safeCode(payload?.error?.code || payload?.error?.reason);
      const description = String(payload?.error?.description || '').slice(0, 180);
      if (response.status !== 404) {
        console.error(`razorpay_request_failed status=${response.status} code=${code || 'none'}`);
      }
      throw new RazorpayRequestError(response.status, code, description);
    }
    return payload;
  } catch (error) {
    if (error instanceof RazorpayRequestError) throw error;
    if (error?.name === 'AbortError') {
      console.error('razorpay_request_failed status=504 code=timeout');
      throw new RazorpayRequestError(504, 'timeout');
    }
    console.error('razorpay_request_failed status=502 code=network');
    throw new RazorpayRequestError(502, 'network');
  } finally {
    clearTimeout(timer);
  }
};

export const isDuplicateReceiptError = (error) =>
  error instanceof RazorpayRequestError
  && error.status === 400
  && /duplicate receipt/i.test(error.description);

export const createRazorpayOrder = (body) => razorpayRequest('POST', '/orders', { body });

export const fetchRazorpayOrder = (orderId) =>
  razorpayRequest('GET', `/orders/${encodeURIComponent(orderId)}`);

export const fetchRazorpayOrderPayments = async (orderId) => {
  const payload = await razorpayRequest('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload)) return payload;
  return [];
};

export const fetchRazorpayPayment = (paymentId) =>
  razorpayRequest('GET', `/payments/${encodeURIComponent(paymentId)}`);

export const createRazorpayRefund = (paymentId, body) =>
  razorpayRequest('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { body });

export const fetchRazorpayRefund = (refundId) =>
  razorpayRequest('GET', `/refunds/${encodeURIComponent(refundId)}`);

const timingSafeEqualText = (actualValue, expectedValue) => {
  const actual = Buffer.from(String(actualValue));
  const expected = Buffer.from(String(expectedValue));
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
};

/** Checkout callback: hex HMAC-SHA256 of `${orderId}|${paymentId}` using the key secret. */
export const verifyRazorpayCheckoutSignature = (orderId, paymentId, signature) => {
  if (!orderId || !paymentId || !signature) return false;
  let secret;
  try {
    secret = selectRazorpayTarget(env).keySecret;
  } catch {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return timingSafeEqualText(signature, expected);
};

/** Webhook: hex HMAC-SHA256 of the raw body using the webhook secret. */
export const verifyRazorpayWebhookSignature = (rawBody, signature) => {
  if (!rawBody || !signature) return false;
  let secret;
  try {
    secret = selectRazorpayTarget(env).webhookSecret;
  } catch {
    return false;
  }
  if (!secret) return false;
  const bodyText = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody));
  const expected = crypto.createHmac('sha256', secret).update(bodyText).digest('hex');
  return timingSafeEqualText(signature, expected);
};
