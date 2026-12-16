import { createHash } from 'node:crypto';

const PATTERNS = Object.freeze({
  email: /[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,255}\.[a-zA-Z]{2,24}/g,
  upi: /[a-zA-Z0-9._-]{2,64}@(?:okicici|okhdfc|oksbi|ybl|upi|paytm|phonepe|ibl|axl)\b/gi,
  contactLink: /(?:https?:\/\/)?(?:www\.)?(?:wa\.me|t\.me|instagram\.com|linkedin\.com)\/[^\s]{0,200}/gi,
  link: /(?:https?:\/\/|www\.)[^\s]{1,200}/gi,
});

const REQUEST_PATTERNS = Object.freeze([
  /\b(?:send|share|give)\s+me\s+your\s+(?:phone|mobile|number|whatsapp|email|e-mail)\b/i,
  /\bwhat(?:'s| is)\s+your\s+(?:phone|mobile|whatsapp|number|email)\b/i,
  /\b(?:message|text|ping)\s+me\s+on\s+whatsapp\b/i,
]);

const PAYMENT_PATTERNS = Object.freeze([
  /\bpay\s+me\s+directly\b/i,
  /\bpayment\s+outside\b/i,
  /\boff[\s-]?platform\s+payment\b/i,
  /\bpaypal\.me\b/i,
  /\bscan\s+my\s+qr\b/i,
  /\bmy\s+qr\s+code\b/i,
]);

const MASKS = Object.freeze({
  phone: '**********',
  email: '***@***.com',
  upi: '***@upi',
  contactLink: '[contact link removed]',
  link: '[link removed]',
});

const REASON_CODES = Object.freeze({
  phone: 'PHONE_NUMBER',
  email: 'EMAIL_ADDRESS',
  upi: 'UPI_ID',
  contact_link: 'CONTACT_LINK',
  contact_request: 'CONTACT_REQUEST',
  payment_request: 'PAYMENT_REQUEST',
  link: 'EXTERNAL_LINK',
});

const SCAN_LIMIT = 5000;
const MAX_PHONE_HITS = 20;

const resetRegex = (regex) => {
  regex.lastIndex = 0;
  return regex;
};

const digitsOnly = (value) => String(value).replace(/\D/g, '');

/**
 * A phone hit is an Indian mobile (optional 0 or 91) or a number that starts with +.
 * Bare digit runs that do not match those shapes are left alone so prices, dates,
 * and ids are not treated as contact details.
 * Spelled-out addresses such as "name at domain dot com" are not detected.
 */
const looksLikePhone = (raw) => {
  const digits = digitsOnly(raw);
  if (digits.length < 10 || digits.length > 15) return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('+') || trimmed.startsWith('00')) return true;
  return /^0?[6-9]\d{9}$/.test(digits) || /^91[6-9]\d{9}$/.test(digits);
};

const phoneSpans = (content) => {
  const limited = content.slice(0, SCAN_LIMIT);
  const pattern = /[+()]?\d(?:[\d\s().-]{0,3}\d){7,16}/g;
  const hits = [];
  let match = pattern.exec(limited);
  while (match) {
    hits.push(match[0]);
    if (hits.length >= MAX_PHONE_HITS) break;
    match = pattern.exec(limited);
  }
  pattern.lastIndex = 0;
  return hits;
};

const phoneHits = (content) =>
  [...new Set(phoneSpans(content).filter(looksLikePhone))].sort((left, right) => right.length - left.length);

const maskPhoneSpan = (content) => phoneHits(content).reduce((next, hit) => next.split(hit).join(MASKS.phone), content);

const replacePattern = (content, pattern, mask) => content.replace(resetRegex(pattern), mask);

export const reasonCodeFor = (detectedType) => REASON_CODES[detectedType] ?? '';

export const maskLeakage = (content, detectedType) => {
  if (typeof content !== 'string') return content;
  if (detectedType === 'phone') return maskPhoneSpan(content);
  if (detectedType === 'contact_link') return replacePattern(content, PATTERNS.contactLink, MASKS.contactLink);
  if (detectedType === 'contact_request' || detectedType === 'payment_request') return maskAllLeakage(content);
  const pattern = PATTERNS[detectedType];
  if (!pattern) return content;
  return replacePattern(content, pattern, MASKS[detectedType] || MASKS.link);
};

export const maskAllLeakage = (content) => {
  if (typeof content !== 'string' || content.length === 0) return content;
  const limited = content.slice(0, SCAN_LIMIT);
  return ['phone', 'email', 'upi', 'contact_link', 'link'].reduce(
    (next, type) => maskLeakage(next, type),
    limited,
  );
};

const matches = (type, content) => {
  if (type === 'phone') return phoneHits(content).length > 0;
  return resetRegex(PATTERNS[type]).test(content);
};

const stripPattern = (content, pattern) => content.replace(resetRegex(pattern), ' ');

const phraseHit = (patterns) => (content) => patterns.some((pattern) => pattern.test(content));

const hit = (detectedType, extra) => ({
  detectedType,
  reasonCode: reasonCodeFor(detectedType),
  ...extra,
});

export const eventKeyFor = (conversationId, senderId, ruleId, content) =>
  createHash('sha256')
    .update([conversationId, senderId, ruleId, String(content).normalize('NFKC').trim().toLowerCase()].join('|'))
    .digest('hex');

export const detectLeakage = (content) => {
  if (typeof content !== 'string' || content.length === 0) return null;
  const limited = content.slice(0, SCAN_LIMIT);
  const withoutContactLinks = stripPattern(limited, PATTERNS.contactLink);
  const withoutLinks = stripPattern(withoutContactLinks, PATTERNS.link);
  const redacted = maskAllLeakage(limited);

  if (matches('phone', withoutLinks)) {
    return hit('phone', {
      qualifying: true,
      confidence: 'high',
      ruleId: 'phone_share',
      violationType: 'contact_share',
      maskedContent: redacted,
    });
  }

  if (matches('email', withoutLinks)) {
    return hit('email', {
      qualifying: true,
      confidence: 'high',
      ruleId: 'email_share',
      violationType: 'contact_share',
      maskedContent: redacted,
    });
  }

  if (matches('upi', withoutLinks)) {
    return hit('upi', {
      qualifying: true,
      confidence: 'high',
      ruleId: 'upi_share',
      violationType: 'contact_share',
      maskedContent: redacted,
    });
  }

  if (matches('contactLink', limited)) {
    return hit('contact_link', {
      qualifying: true,
      confidence: 'low',
      ruleId: 'contact_link',
      violationType: 'contact_share',
      maskedContent: redacted,
    });
  }

  if (phraseHit(REQUEST_PATTERNS)(limited)) {
    return hit('contact_request', {
      qualifying: true,
      confidence: 'low',
      ruleId: 'contact_request',
      violationType: 'contact_request',
      maskedContent: redacted,
    });
  }

  if (phraseHit(PAYMENT_PATTERNS)(limited)) {
    return hit('payment_request', {
      qualifying: true,
      confidence: 'low',
      ruleId: 'payment_request',
      violationType: 'off_platform_payment_request',
      maskedContent: redacted,
    });
  }

  if (matches('link', limited)) {
    return hit('link', {
      qualifying: false,
      confidence: 'none',
      ruleId: 'general_link',
      violationType: '',
      maskedContent: redacted,
    });
  }

  return null;
};
