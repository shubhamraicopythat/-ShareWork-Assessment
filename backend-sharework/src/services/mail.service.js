import { Resend } from 'resend';

import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { OTP_PURPOSE } from '../utils/otp.js';
import { AppError } from '../utils/AppError.js';
import { renderNoticeEmail, renderOtpEmail } from './email/documents.js';
import { sendWithResendClient } from './email/liveTransport.js';

const resend = new Resend(env.RESEND_API_KEY);

const shouldSkipOtpEmail = (email) =>
  env.NODE_ENV === 'test' || /@example\.com$/i.test(String(email));

const logMailError = (label, error) => {
  if (env.NODE_ENV === 'production') {
    console.error(label);
    return;
  }

  console.error(label, error?.name || error?.message || 'send failed');
};

export const sendOtpEmail = async (email, otp, purpose = OTP_PURPOSE.VERIFY, role) => {
  if (shouldSkipOtpEmail(email)) {
    return {
      skipped: true,
    };
  }

  if (!env.RESEND_FROM) {
    throw new AppError('Email sender is not configured', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  const rendered = renderOtpEmail({
    purpose,
    otp,
    minutes: env.OTP_EXPIRY_MIN,
    role,
  });

  try {
    const { data, error } = await sendWithResendClient(resend, {
      from: env.RESEND_FROM,
      to: [email],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (error) {
      logMailError('Resend email error', error);
      throw new AppError('Unable to send verification email', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }

    return {
      skipped: false,
      id: data?.id,
    };
  } catch (error) {
    logMailError('Unable to send OTP email', error);

    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      'Unable to send verification email',
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
};

const FIRST_CONTACT_SUBJECT = 'You Have a New Message on ShareWork!';
const FIRST_CONTACT_BODY =
  'Hey there! A customer has started a conversation with you on ShareWork. Log in to view their message and respond.';
const FIRST_CONTACT_CTA = 'Open ShareWork';
const FIRST_CONTACT_FOOTER = 'Automated notification from ShareWork.';

const sendWithResend = (payload, options) => sendWithResendClient(resend, payload, options);

const canonicalAppUrl = () => {
  const url = new URL(env.CLIENT_URL);
  url.hash = '';
  url.search = '';
  url.pathname = '/';
  return url.toString();
};

export const EMAIL_APP_URL = canonicalAppUrl();

let firstContactTransport = sendWithResend;

export const setFirstContactTransportForTests = (transport) => {
  firstContactTransport = transport ?? sendWithResend;
};

export const buildConversationUrl = (conversationId) => {
  const id = String(conversationId);
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    throw new AppError('Invalid conversation link', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  const url = new URL(EMAIL_APP_URL);
  url.pathname = '/';
  url.search = `?conversation=${id}`;
  url.hash = '';
  return url.toString();
};

export const sendFirstContactEmail = async ({ to, conversationId, idempotencyKey, role }) => {
  if (!env.RESEND_FROM) {
    console.error('First-contact email failed');
    return { outcome: 'failed', id: null };
  }

  let conversationUrl;
  try {
    conversationUrl = buildConversationUrl(conversationId);
  } catch {
    console.error('First-contact email failed');
    return { outcome: 'failed', id: null };
  }

  const rendered = renderNoticeEmail({
    role,
    subject: FIRST_CONTACT_SUBJECT,
    eyebrow: 'New message',
    heading: 'You have a new message',
    body: FIRST_CONTACT_BODY,
    href: conversationUrl,
    cta: FIRST_CONTACT_CTA,
    footer: FIRST_CONTACT_FOOTER,
  });

  try {
    const result = await firstContactTransport(
      {
        from: env.RESEND_FROM,
        to: [to],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      },
      { idempotencyKey },
    );

    if (result?.error) {
      console.error('First-contact email failed');
      return { outcome: 'failed', id: null };
    }

    return { outcome: 'sent', id: result?.data?.id ?? null };
  } catch {
    console.error('First-contact email failed');
    return { outcome: 'unknown', id: null };
  }
};

export const FIRST_CONTACT_COPY = Object.freeze({
  subject: FIRST_CONTACT_SUBJECT,
  body: FIRST_CONTACT_BODY,
  cta: FIRST_CONTACT_CTA,
  footer: FIRST_CONTACT_FOOTER,
});

const RESUMED_CONVERSATION_SUBJECT = 'A conversation resumed on ShareWork';
const RESUMED_CONVERSATION_BODY =
  'There is new activity in your ShareWork conversation. Log in to view the latest message and respond.';
const RESUMED_CONVERSATION_CTA = 'Open ShareWork';
const RESUMED_CONVERSATION_FOOTER = 'Automated notification from ShareWork.';

let resumedConversationTransport = sendWithResend;

export const setResumedConversationTransportForTests = (transport) => {
  resumedConversationTransport = transport ?? sendWithResend;
};

export const sendResumedConversationEmail = async ({ to, conversationId, idempotencyKey, role }) => {
  if (!env.RESEND_FROM) {
    console.error('Resumed-conversation email failed');
    return { outcome: 'failed', id: null };
  }

  let conversationUrl;
  try {
    conversationUrl = buildConversationUrl(conversationId);
  } catch {
    console.error('Resumed-conversation email failed');
    return { outcome: 'failed', id: null };
  }

  const rendered = renderNoticeEmail({
    role,
    subject: RESUMED_CONVERSATION_SUBJECT,
    eyebrow: 'Conversation resumed',
    heading: 'A conversation resumed',
    body: RESUMED_CONVERSATION_BODY,
    href: conversationUrl,
    cta: RESUMED_CONVERSATION_CTA,
    footer: RESUMED_CONVERSATION_FOOTER,
  });

  try {
    const result = await resumedConversationTransport(
      {
        from: env.RESEND_FROM,
        to: [to],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      },
      { idempotencyKey },
    );

    if (result?.error) {
      console.error('Resumed-conversation email failed');
      return { outcome: 'failed', id: null };
    }

    return { outcome: 'sent', id: result?.data?.id ?? null };
  } catch {
    console.error('Resumed-conversation email failed');
    return { outcome: 'unknown', id: null };
  }
};

export const RESUMED_CONVERSATION_COPY = Object.freeze({
  subject: RESUMED_CONVERSATION_SUBJECT,
  body: RESUMED_CONVERSATION_BODY,
  cta: RESUMED_CONVERSATION_CTA,
  footer: RESUMED_CONVERSATION_FOOTER,
});
