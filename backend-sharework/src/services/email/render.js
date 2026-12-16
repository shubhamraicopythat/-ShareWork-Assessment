import { escapeHtml } from './escape.js';
import { EMAIL_CHROME, resolveEmailTheme } from './theme.js';

export const EMAIL_FOOTER = 'Automated notification from ShareWork.';

const cleanSubject = (subject) => String(subject ?? '').replace(/[\r\n]+/g, ' ').trim();

const textLine = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

export const renderEmail = ({
  role,
  subject,
  eyebrow = '',
  heading = '',
  paragraphs = [],
  rows = [],
  otp = '',
  href = '',
  cta = '',
  footer = EMAIL_FOOTER,
} = {}) => {
  const theme = resolveEmailTheme(role);
  const chrome = EMAIL_CHROME;
  const safeHref = textLine(href);
  const safeCta = textLine(cta);
  const showAction = Boolean(safeHref && safeCta);
  const code = textLine(otp);
  const safeEyebrow = textLine(eyebrow);
  const safeHeading = textLine(heading);
  const safeParagraphs = paragraphs.map((paragraph) => textLine(paragraph)).filter(Boolean);
  const safeRows = rows
    .filter((row) => Array.isArray(row) && row.length >= 2)
    .map(([label, value]) => [textLine(label), textLine(value)]);
  const safeFooter = textLine(footer);

  const accentRow = theme.bar
    ? `<tr><td style="height:4px;line-height:4px;font-size:0;background:${theme.bar};">&nbsp;</td></tr>`
    : '';
  const eyebrowHtml = safeEyebrow
    ? `<p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${theme.eyebrow};">${escapeHtml(safeEyebrow)}</p>`
    : '';
  const headingHtml = safeHeading
    ? `<p style="margin:0 0 14px;font-size:20px;line-height:1.3;font-weight:700;color:${chrome.brand};">${escapeHtml(safeHeading)}</p>`
    : '';
  const bodyHtml = safeParagraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${chrome.ink};">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
  const otpHtml = code
    ? `<p style="margin:0 0 18px;padding:16px 18px;background:${theme.soft};border:2px solid ${theme.otpBorder};border-radius:8px;font-family:Arial,sans-serif;font-size:28px;line-height:1.2;font-weight:700;letter-spacing:0.28em;color:${chrome.brand};text-align:center;">${escapeHtml(code)}</p>`
    : '';
  const factsHtml = safeRows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${chrome.line};border-radius:8px;border-collapse:separate;">${safeRows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:8px 12px;border-bottom:1px solid ${chrome.line};font-size:13px;color:${chrome.muted};width:38%;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid ${chrome.line};font-size:13px;color:${chrome.ink};font-weight:600;">${escapeHtml(value)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const actionHtml = showAction
    ? `<p style="margin:22px 0 0;"><a href="${escapeHtml(safeHref)}" style="display:inline-block;background:${chrome.brand};color:${chrome.brandText};text-decoration:none;font-size:14px;font-weight:700;padding:12px 18px;border-radius:999px;">${escapeHtml(safeCta)}</a></p>`
    : '';
  const footerHtml = safeFooter
    ? `<p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:${chrome.muted};">${escapeHtml(safeFooter)}</p>`
    : '';

  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:0;background:${chrome.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${chrome.page};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${chrome.card};border:1px solid ${chrome.line};border-radius:12px;overflow:hidden;">
<tr><td style="padding:22px 24px;background:${chrome.brand};color:${chrome.brandText};font-family:Arial,sans-serif;font-size:18px;font-weight:700;">ShareWork</td></tr>
${accentRow}<tr><td style="padding:24px;font-family:Arial,sans-serif;">
${eyebrowHtml}${headingHtml}${bodyHtml}${otpHtml}${factsHtml}${actionHtml}${footerHtml}
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  const lines = [];
  if (safeEyebrow) lines.push(safeEyebrow);
  if (safeHeading) lines.push(safeHeading);
  if ((safeEyebrow || safeHeading) && safeParagraphs.length > 0) lines.push('');
  lines.push(...safeParagraphs);
  if (safeRows.length > 0) {
    lines.push('');
    for (const [label, value] of safeRows) lines.push(`${label}: ${value}`);
  }
  if (code) {
    lines.push('');
    lines.push(`Code: ${code}`);
  }
  if (showAction) {
    lines.push('');
    lines.push(`${safeCta}: ${safeHref}`);
  }
  if (safeFooter) {
    lines.push('');
    lines.push(safeFooter);
  }

  return {
    subject: cleanSubject(subject),
    html,
    text: lines.join('\n'),
  };
};
