import { classifyStoredPhone, canonicalStoredPhone } from './phoneShapes.js';
import { DEFAULT_PHONE_COUNTRY, normalizePhone } from './phone.js';

const SEPARATORS = /[\s().-]/g;

const attemptPlan = (trimmed) => {
  const compact = trimmed.replace(SEPARATORS, '');
  const attempts = [];
  const push = (label, value) => {
    if (value && !attempts.some((item) => item.value === value)) {
      attempts.push({ label, value });
    }
  };
  push('trimmed', trimmed);
  push('separators-removed', compact);
  if (compact.startsWith('00')) push('international-00-prefix', `+${compact.slice(2)}`);
  if (/^0\d+$/.test(compact)) push('trunk-zero-removed', compact.slice(1));
  return attempts;
};

export const inspectStoredPhone = (stored) => {
  const shape = classifyStoredPhone(stored);
  if (typeof stored !== 'string') {
    return {
      shape,
      length: null,
      digitCount: null,
      parsed: false,
      assessment: 'invalid',
      reason: 'not-a-string',
      path: null,
      country: null,
      canonical: null,
    };
  }

  const trimmed = stored.trim();
  const digitCount = stored.replace(/\D/g, '').length;
  const length = stored.length;
  if (!trimmed) {
    return {
      shape,
      length,
      digitCount,
      parsed: false,
      assessment: 'empty',
      reason: 'blank',
      path: null,
      country: null,
      canonical: null,
    };
  }

  for (const attempt of attemptPlan(trimmed)) {
    const parsed = attempt.value.startsWith('+')
      ? normalizePhone(attempt.value)
      : normalizePhone(attempt.value, DEFAULT_PHONE_COUNTRY);
    if (!parsed.ok) continue;
    const reason = attempt.value.startsWith('+')
      ? `parsed-after-${attempt.label}-as-explicit-international`
      : `parsed-after-${attempt.label}-with-default-country-IN`;
    return {
      shape,
      length,
      digitCount,
      parsed: true,
      assessment: 'parsed',
      reason,
      path: attempt.label,
      country: parsed.country,
      canonical: parsed.e164,
    };
  }

  let assessment = 'ambiguous';
  let reason = 'no-parse-without-guessing-another-country';
  if (digitCount < 8) {
    assessment = 'invalid';
    reason = 'fewer-than-8-digits';
  } else if (trimmed.startsWith('+')) {
    assessment = 'invalid';
    reason = 'explicit-international-number-failed-validation';
  } else if (/^\d+$/.test(trimmed)) {
    assessment = 'missing-country-context';
    reason = 'digit-string-failed-when-read-as-india';
  } else {
    assessment = 'unsupported-legacy-or-invalid';
    reason = 'punctuation-or-text-failed-validation';
  }

  return {
    shape,
    length,
    digitCount,
    parsed: false,
    assessment,
    reason,
    path: null,
    country: null,
    canonical: canonicalStoredPhone(stored),
  };
};

const publicFields = (row) => ({
  diagnosticId: row.diagnosticId,
  collisionGroup: row.collisionGroup,
  role: row.role,
  createdOn: row.createdOn,
  isVerified: row.isVerified,
  moderationStatus: row.moderationStatus,
  shape: row.shape,
  length: row.length,
  digitCount: row.digitCount,
  parsed: row.parsed,
  assessment: row.assessment,
  reason: row.reason,
  path: row.path,
  country: row.country,
});

export const buildPhoneReview = (docs) => {
  const rows = docs.map((doc) => {
    const detail = inspectStoredPhone(doc.phone);
    return {
      documentId: doc._id == null ? null : String(doc._id),
      role: typeof doc.role === 'string' ? doc.role : 'absent',
      createdOn: doc.createdAt instanceof Date ? doc.createdAt.toISOString().slice(0, 10) : null,
      isVerified: Boolean(doc.isVerified),
      moderationStatus: typeof doc.moderationStatus === 'string' ? doc.moderationStatus : 'absent',
      ...detail,
    };
  });

  const byCanonical = new Map();
  for (const row of rows) {
    if (!row.canonical) continue;
    const group = byCanonical.get(row.canonical) || [];
    group.push(row);
    byCanonical.set(row.canonical, group);
  }

  const collisions = [];
  let collisionNumber = 0;
  for (const group of byCanonical.values()) {
    if (group.length < 2) continue;
    collisionNumber += 1;
    const collisionGroup = `collision-${collisionNumber}`;
    group.forEach((row, index) => {
      row.diagnosticId = `${collisionGroup}-member-${index + 1}`;
      row.collisionGroup = collisionGroup;
    });
    collisions.push({
      group: collisionGroup,
      members: group.length,
      shapes: group.map((row) => row.shape),
      reasons: group.map((row) => row.reason),
      countries: group.map((row) => row.country),
      samePerson: false,
      note: 'These stored values normalize to one E.164 value. That does not establish that the accounts belong to one person.',
    });
  }

  const unparseable = rows.filter((row) => !row.parsed && !['missing', 'null', 'empty', 'whitespace'].includes(row.shape));
  unparseable.forEach((row, index) => {
    row.diagnosticId = `unparseable-${index + 1}`;
    row.collisionGroup = null;
  });

  const attention = rows.filter((row) => row.diagnosticId);
  return {
    collisions,
    unparseable: unparseable.map(publicFields),
    attention: attention.map(publicFields),
    restricted: attention.map((row) => ({
      ...publicFields(row),
      documentId: row.documentId,
    })),
  };
};

export const assertReviewIsPublic = (value) => {
  const text = JSON.stringify(value);
  if (/@/.test(text) || /\+\d/.test(text) || /\d{8,}/.test(text)) {
    throw new Error('Phone review output failed the privacy check.');
  }
};
