import { env } from '../config/env.js';
import { renderDetailEmail } from './email/documents.js';
import { EMAIL_APP_URL, buildConversationUrl } from './mail.service.js';

const plain = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

const STATUS_LABELS = Object.freeze({
  pending: 'Pending',
  connecting: 'Connecting',
  connected: 'Connected',
  failed: 'Failed',
});

export const formatRequestTimestamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${hours}:${minutes} UTC`;
};

export const statusLabel = (status) => STATUS_LABELS[status] ?? 'Pending';

export const displayServiceName = (serviceName) => plain(serviceName) || 'Not specified';

export const buildAdminRequestUrl = (requestId, base = env.ADMIN_APP_URL) => {
  if (!/^[a-f0-9]{24}$/i.test(String(requestId || ''))) return null;
  if (!base || typeof base !== 'string' || !base.trim()) return null;

  let url;
  try {
    url = new URL(base.trim());
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.search || url.hash) return null;

  url.pathname = `/connection-requests/${String(requestId)}`;
  url.search = '';
  url.hash = '';
  return url.toString();
};

export const buildCustomerHomeUrl = () => {
  try {
    const url = new URL(EMAIL_APP_URL);
    url.pathname = '/';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
};

export const buildCustomerConversationUrl = (conversationId) => {
  if (!conversationId) return null;
  try {
    return buildConversationUrl(conversationId);
  } catch {
    return null;
  }
};

const requestRows = (data) => [
  ['Request ID', plain(data.requestId)],
  ['Customer', plain(data.customerName) || 'ShareWork customer'],
  ['Provider', plain(data.providerName) || 'ShareWork provider'],
  ['Service', displayServiceName(data.serviceName)],
  ['Submitted', formatRequestTimestamp(data.createdAt)],
  ['Status', statusLabel(data.status)],
];

export const renderAdminNewRequestEmail = (data) => {
  const requestId = plain(data.requestId);
  const rows = [
    ['Request ID', requestId],
    ['Customer', plain(data.customerName) || 'ShareWork customer'],
    ['Customer email', plain(data.customerEmail) || 'Not available'],
    ['Provider', plain(data.providerName) || 'ShareWork provider'],
    ['Service', displayServiceName(data.serviceName)],
    ['Submitted', formatRequestTimestamp(data.createdAt)],
    ['Status', statusLabel(data.status)],
  ];
  const paragraphs = [
    'Dear Admin,',
    'A new connection request has been submitted on ShareWork and is awaiting processing.',
    data.status === 'pending'
      ? 'The provider is currently unavailable, so this request is pending. No estimated wait time is available.'
      : 'The provider is online and the existing chat can be opened. This does not mean the provider has accepted the request.',
    data.adminUrl
      ? 'Open the request in the Admin Panel to review the details and status.'
      : 'An Admin Panel link is not configured for this environment. Search the Connection Requests page for this Request ID.',
  ];

  return renderDetailEmail({
    role: 'neutral',
    subject: `New Connection Request ${requestId} — ShareWork`,
    eyebrow: 'New connection request',
    paragraphs,
    rows,
    href: data.adminUrl || '',
    cta: 'Review request',
  });
};

export const renderCustomerConfirmationEmail = (data) => {
  const requestId = plain(data.requestId);
  const name = plain(data.customerName) || 'there';
  const rows = requestRows(data).filter(([label]) => label !== 'Customer');
  const paragraphs = [
    `Dear ${name},`,
    'Your connection request has been received.',
    'The provider is online and your conversation is open. This does not mean the provider has accepted or started the chat.',
    'You can open ShareWork to view the conversation.',
  ];

  return renderDetailEmail({
    role: 'customer',
    subject: `Your ShareWork Connection Request ${requestId}`,
    eyebrow: 'Request received',
    paragraphs,
    rows,
    href: data.customerUrl || '',
    cta: 'Open ShareWork',
  });
};

export const renderAdminProviderOnlineEmail = (data) => {
  const requestId = plain(data.requestId);
  const availability = plain(data.availability) || 'Online';
  const rows = [
    ['Request ID', requestId],
    ['Customer', plain(data.customerName) || 'ShareWork customer'],
    ['Provider', plain(data.providerName) || 'ShareWork provider'],
    ['Provider ID', plain(data.providerId) || 'Not available'],
    ['Status', statusLabel(data.status)],
    ['Availability', availability],
    ['Updated', formatRequestTimestamp(data.updatedAt)],
  ];
  const paragraphs = [
    'Dear Admin,',
    'A provider with a pending connection request is now online.',
    'This does not mean the provider has accepted the request, started the chat, or approved an agreement.',
    data.adminUrl
      ? 'Open the request in the Admin Panel to review it.'
      : 'An Admin Panel link is not configured for this environment. Search the Connection Requests page for this Request ID.',
  ];

  return renderDetailEmail({
    role: 'neutral',
    subject: `Provider online for Request ${requestId} — ShareWork`,
    eyebrow: 'Provider online',
    paragraphs,
    rows,
    href: data.adminUrl || '',
    cta: 'Review request',
  });
};

export const renderCustomerPendingEmail = (data) => {
  const requestId = plain(data.requestId);
  const name = plain(data.customerName) || 'there';
  const rows = requestRows(data).filter(([label]) => label !== 'Customer');
  const paragraphs = [
    `Dear ${name},`,
    'Your request has been received. The Provider is currently unavailable, so your request is pending. We’ll update you when the connection status changes.',
  ];

  return renderDetailEmail({
    role: 'customer',
    subject: `Your ShareWork Connection Request ${requestId}`,
    eyebrow: 'Request pending',
    paragraphs,
    rows,
    href: data.customerUrl || '',
    cta: 'Open ShareWork',
  });
};
