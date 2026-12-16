import { z } from 'zod';
import { detectLeakage } from '../utils/leakageDetection.js';

const OBFUSCATED_EMAIL_RE =
  /\b[A-Z0-9._%+-]{1,64}\s*(?:@|\[at\]|\(at\)|\bat\b)\s*[A-Z0-9.-]{1,255}\s*(?:\.|\[dot\]|\(dot\)|\bdot\b)\s*[A-Z]{2,24}\b/i;
const SOCIAL_HANDLE_RE =
  /\b(?:whatsapp|telegram|instagram|linkedin|discord|skype)\s*(?:handle|id|username)?\s*[:@]\s*[A-Z0-9._-]{2,100}\b/i;

export const CONTACT_DETAILS_MESSAGE =
  'Contact details and off-platform communication information are not allowed here.';

export const contactIssue = (value, ctx, options = {}) => {
  if (typeof value !== 'string' || !value.trim()) return;

  const leakage = detectLeakage(value);
  const allowLinks = options.allowLinks === true;
  const blockedLeakage =
    leakage?.qualifying && !(allowLinks && leakage.detectedType === 'link');

  if (blockedLeakage || OBFUSCATED_EMAIL_RE.test(value) || SOCIAL_HANDLE_RE.test(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: CONTACT_DETAILS_MESSAGE,
    });
  }
};

export const contactFreeString = (schema, options) =>
  schema.superRefine((value, ctx) => contactIssue(value, ctx, options));

export const contactFreeUrl = (schema) =>
  schema.superRefine((value, ctx) => contactIssue(value, ctx, { allowLinks: true }));
