import { EMAIL_FOOTER, renderEmail } from './render.js';

export const renderOtpEmail = ({ purpose, otp, minutes, role } = {}) => {
  const reset = purpose === 'reset';
  const kind = reset ? 'password reset' : 'verification';
  const sentence = `Your ShareWork ${kind} code is ${otp}. It expires in ${minutes} minutes. If you did not request this, ignore this email.`;

  return renderEmail({
    role,
    subject: reset ? 'ShareWork password reset code' : 'ShareWork verification code',
    eyebrow: reset ? 'Password reset' : 'Email verification',
    heading: reset ? 'Reset your password' : 'Verify your email',
    paragraphs: [sentence],
    otp,
    footer: EMAIL_FOOTER,
  });
};

export const renderNoticeEmail = ({
  subject,
  role,
  eyebrow,
  heading,
  body,
  href,
  cta,
  footer = EMAIL_FOOTER,
} = {}) =>
  renderEmail({
    role,
    subject,
    eyebrow,
    heading,
    paragraphs: body ? [body] : [],
    href,
    cta,
    footer,
  });

export const renderDetailEmail = ({
  subject,
  role = 'neutral',
  eyebrow,
  heading,
  paragraphs = [],
  rows = [],
  href,
  cta,
  footer = EMAIL_FOOTER,
} = {}) =>
  renderEmail({
    role,
    subject,
    eyebrow,
    heading,
    paragraphs,
    rows,
    href,
    cta,
    footer,
  });
