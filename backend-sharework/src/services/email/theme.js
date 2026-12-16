export const EMAIL_CHROME = Object.freeze({
  page: '#F6F6F7',
  card: '#FFFFFF',
  ink: '#222325',
  muted: '#62646A',
  line: '#E4E5E7',
  brand: '#111111',
  brandText: '#FFFFFF',
});

export const CUSTOMER_EMAIL_THEME = Object.freeze({
  name: 'customer',
  bar: '#2563EB',
  eyebrow: '#1E40AF',
  soft: '#EFF6FF',
  otpBorder: '#1E40AF',
});

export const PROVIDER_EMAIL_THEME = Object.freeze({
  name: 'provider',
  bar: '#16A34A',
  eyebrow: '#166534',
  soft: '#F0FDF4',
  otpBorder: '#166534',
});

export const NEUTRAL_EMAIL_THEME = Object.freeze({
  name: 'neutral',
  bar: null,
  eyebrow: '#62646A',
  soft: '#FFFFFF',
  otpBorder: '#111111',
});

export const resolveEmailTheme = (role) => {
  if (role === 'customer') return CUSTOMER_EMAIL_THEME;
  if (role === 'provider') return PROVIDER_EMAIL_THEME;
  return NEUTRAL_EMAIL_THEME;
};
