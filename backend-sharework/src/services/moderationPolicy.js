/**
 * Single sanction table for chat moderation.
 *
 * High-confidence contact sharing (phone, email, listed UPI) permanently blocks
 * the sender, whether that sender is the customer or the provider. This is the
 * approved product rule for a confirmed share. It does not copy the old
 * one-strike provider / three-strike customer split, and it does not apply fee
 * forfeiture, badge removal, escrow holds, or the Terms' monetary penalty.
 *
 * Contact requests, off-platform payment phrases, and contact-channel links are
 * qualifying enough to reject the message, block the chat, and hold both
 * accounts. They are not authorized for an automatic permanent block.
 * A bare documentation URL is not a qualifying incident.
 */

export const RESOLUTION_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SUPPORT_EMAIL = 'support@thesharework.com';

const PERMANENT_SHARE_RULES = new Set(['phone_share', 'email_share', 'upi_share']);

export const permanentAuthorized = (event, role) => {
  if (role !== 'customer' && role !== 'provider') return false;
  if (!event || event.confidence !== 'high') return false;
  if (event.violationType !== 'contact_share') return false;
  return PERMANENT_SHARE_RULES.has(event.ruleId);
};

export const categoryLabel = (ruleId) => {
  const labels = {
    phone_share: 'Phone number',
    email_share: 'Email address',
    upi_share: 'UPI or payment identifier',
    contact_link: 'Contact or social link',
    contact_request: 'Contact request',
    payment_request: 'Off-platform payment request',
    general_link: 'External link',
  };
  return labels[ruleId] || 'Chat policy';
};
