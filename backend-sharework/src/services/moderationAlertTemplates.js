import { env } from '../config/env.js';
import { renderDetailEmail } from './email/documents.js';
import { SUPPORT_EMAIL } from './moderationPolicy.js';

const plain = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

const REASONS = Object.freeze({
  PHONE_NUMBER: 'Phone number',
  EMAIL_ADDRESS: 'Email address',
  phone: 'Phone number',
  email: 'Email address',
});

export const buildAdminViolationUrl = (violationId, base = env.ADMIN_APP_URL) => {
  if (!/^[a-f0-9]{24}$/i.test(String(violationId || ''))) return null;
  if (!base || typeof base !== 'string' || !base.trim()) return null;
  let url;
  try {
    url = new URL(base.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  url.pathname = `/violations/${String(violationId)}`;
  url.search = '';
  url.hash = '';
  return url.toString();
};

const formatStamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
};

export const renderModerationAlertEmail = (data) => {
  const providerName = plain(data.providerName) || 'Provider';
  const providerId = plain(data.providerId);
  const violationId = plain(data.violationId);
  const reason = REASONS[data.reasonCode] || 'Contact details';
  const when = formatStamp(data.createdAt);
  const adminUrl = buildAdminViolationUrl(violationId);
  const paragraphs = [
    'Dear Admin,',
    'A provider chat message was rejected because it contained personal contact details. The provider account has been blocked.',
    adminUrl
      ? 'Open the violation in the Admin Panel to review it.'
      : 'An Admin Panel link is not configured. Search Chat Violations for this violation ID.',
  ];
  const rows = [
    ['Violation ID', violationId],
    ['Provider', providerName],
    ['Provider ID', providerId],
    ['Reason', reason],
    ['Detected', when],
    ['Message', 'Rejected and not delivered'],
    ['Account', data.accountBlocked === false ? 'Review required' : 'Blocked'],
  ];
  return renderDetailEmail({
    role: 'neutral',
    subject: `Provider blocked — violation ${violationId}`,
    eyebrow: 'Provider blocked',
    paragraphs,
    rows,
    href: adminUrl || '',
    cta: 'Review violation',
  });
};

const categoryText = (labels) => (labels.length ? labels.join(', ') : 'None recorded for this account');

export const renderHoldEmail = ({ role, wasSender, categories, resolveAt }) => {
  const labels = categoryText(categories);
  const when = formatStamp(resolveAt);
  const paragraphs = [
    wasSender
      ? 'Your message was not delivered.'
      : 'No qualifying message from your account was recorded for this incident.',
    'The conversation is suspended.',
    'Your account is temporarily restricted while ShareWork reviews the chat. A temporary hold is not a final permanent decision.',
    wasSender
      ? `The category recorded for your account: ${labels}.`
      : 'The other participant is not described here, and this message does not mean you committed the same act.',
    `ShareWork will finish this review by ${when}, or sooner when the evidence is clear.`,
    `To appeal or ask a question, email ${SUPPORT_EMAIL}.`,
  ];
  return renderDetailEmail({
    role: role === 'provider' ? 'provider' : 'customer',
    subject: 'Your ShareWork account is temporarily restricted',
    eyebrow: 'Temporary hold',
    paragraphs,
    rows: [
      ['Account status', 'Temporary safety hold'],
      ['Conversation', 'Suspended'],
      ['Your recorded category', labels],
      ['Review deadline', when],
    ],
  });
};

export const renderFinalBlockEmail = ({ role, categories }) => {
  const labels = categoryText(categories);
  return renderDetailEmail({
    role: role === 'provider' ? 'provider' : 'customer',
    subject: 'Your ShareWork account is permanently blocked',
    eyebrow: 'Permanent block',
    paragraphs: [
      'Your account is now permanently blocked.',
      `ShareWork applied this decision because a high-confidence contact-sharing rule matched a message you sent. Category: ${labels}.`,
      'This email does not include the other participant’s message or any phone number, email address, or UPI id.',
      `To appeal, email ${SUPPORT_EMAIL}.`,
    ],
    rows: [
      ['Account status', 'Permanently blocked'],
      ['Category', labels],
    ],
  });
};

export const renderRestoreEmail = ({ role, hadOwnEvent }) =>
  renderDetailEmail({
    role: role === 'provider' ? 'provider' : 'customer',
    subject: 'Your temporary ShareWork restriction has ended',
    eyebrow: 'Hold ended',
    paragraphs: [
      'The temporary restriction on your account has ended.',
      hadOwnEvent
        ? 'ShareWork did not apply a permanent block. The conversation remains suspended until a separate reopen decision.'
        : 'No independent violation was recorded for your account. The conversation remains suspended until a separate reopen decision.',
      'This email does not say that the other participant was or was not blocked.',
      `Questions can go to ${SUPPORT_EMAIL}.`,
    ],
    rows: [
      ['Account status', 'Temporary hold removed'],
      ['Conversation', 'Still suspended'],
    ],
  });

export const renderIncidentAdminEmail = ({ incident }) => {
  const adminUrl = buildAdminViolationUrl(incident.id);
  const eventRows = (incident.events || []).slice(0, 8).map((event, index) => [
    `Event ${index + 1}`,
    `${event.actorRole || 'user'} ${event.actorId || ''} · ${event.ruleId || event.detectedType || 'event'} · ${event.confidence || ''}`,
  ]);
  return renderDetailEmail({
    role: 'neutral',
    subject: `Chat safety review ${incident.id}`,
    eyebrow: 'Safety review',
    paragraphs: [
      'A chat incident opened. Both participants were placed on a temporary safety hold when the qualifying rule matched.',
      'A temporary hold is not a finding that both people committed the same act.',
      adminUrl
        ? 'Open the incident in the Admin panel. The page shows redacted evidence.'
        : 'An Admin panel link is not configured. Search Chat Violations for this incident id.',
    ],
    rows: [
      ['Incident', incident.id],
      ['Conversation', incident.conversationId],
      ['Customer', incident.customer?.id || ''],
      ['Provider', incident.provider?.id || ''],
      ['Initiator', incident.initiatorId],
      ['Deadline', formatStamp(incident.resolveAt)],
      ['Customer outcome', incident.customerOutcome],
      ['Provider outcome', incident.providerOutcome],
      ...eventRows,
    ],
    href: adminUrl || '',
    cta: 'Review incident',
  });
};
