import { DEFAULT_PHONE_COUNTRY, normalizePhone } from './phone.js';

const SEPARATORS = /[\s().-]/g;

export const classifyStoredPhone = (value) => {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (typeof value !== 'string') return 'non-string';
  if (value === '') return 'empty';
  if (/^\s+$/.test(value)) return 'whitespace';
  if (/^\+\d+$/.test(value)) return 'e164';
  if (value.includes('+') && /[^\d+]/.test(value)) return 'punctuated-international';
  if (/^0\d+$/.test(value)) return 'trunk-prefix';
  if (/^91\d{10}$/.test(value)) return 'india-91-prefix';
  if (/^\d+$/.test(value)) return 'national-digits';
  return 'other';
};

export const canonicalStoredPhone = (stored) => {
  if (typeof stored !== 'string') return null;
  const trimmed = stored.trim();
  if (!trimmed) return null;

  const compact = trimmed.replace(SEPARATORS, '');
  const attempts = [];
  const push = (value) => {
    if (value && !attempts.includes(value)) attempts.push(value);
  };
  push(trimmed);
  push(compact);
  if (compact.startsWith('00')) push(`+${compact.slice(2)}`);
  if (/^0\d+$/.test(compact)) push(compact.slice(1));

  for (const attempt of attempts) {
    const parsed = attempt.startsWith('+')
      ? normalizePhone(attempt)
      : normalizePhone(attempt, DEFAULT_PHONE_COUNTRY);
    if (parsed.ok) return parsed.e164;
  }
  return null;
};

export const summarizePhoneValues = (values) => {
  const shapes = {};
  const groups = new Map();
  let unparseable = 0;

  for (const value of values) {
    const shape = classifyStoredPhone(value);
    shapes[shape] = (shapes[shape] || 0) + 1;
    if (shape === 'missing' || shape === 'null' || shape === 'empty' || shape === 'whitespace' || shape === 'non-string') {
      continue;
    }
    const canonical = canonicalStoredPhone(value);
    if (!canonical) {
      unparseable += 1;
      continue;
    }
    const group = groups.get(canonical) || { documents: 0, shapes: new Set() };
    group.documents += 1;
    group.shapes.add(shape);
    groups.set(canonical, group);
  }

  let normalizedCollisionGroups = 0;
  let normalizedCollisionDocuments = 0;
  for (const group of groups.values()) {
    if (group.documents > 1) {
      normalizedCollisionGroups += 1;
      normalizedCollisionDocuments += group.documents;
    }
  }

  return {
    shapes,
    unparseable,
    normalizedCollisionGroups,
    normalizedCollisionDocuments,
  };
};
