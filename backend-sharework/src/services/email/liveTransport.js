let liveEmailAttempts = 0;

export const liveEmailAttemptCount = () => liveEmailAttempts;

const liveEmailBlocked = () =>
  process.env.EMAIL_TRANSPORT === 'stub' || process.env.NODE_ENV === 'test';

/**
 * The only path that may call Resend. Test runs set EMAIL_TRANSPORT=stub
 * before importing services. NODE_ENV=test is a second lock, not the only one.
 */
export const sendWithResendClient = (resend, payload, options) => {
  if (liveEmailBlocked()) {
    return Promise.resolve({
      data: null,
      error: { name: 'live_email_blocked', message: 'Live Resend is disabled' },
    });
  }
  liveEmailAttempts += 1;
  return resend.emails.send(payload, options);
};

export const assertIsolatedTestEnvironment = () => {
  if (process.env.EMAIL_TRANSPORT !== 'stub') {
    throw new Error('EMAIL_TRANSPORT=stub is required before a test can send mail');
  }
  if (!String(process.env.RESEND_API_KEY || '').startsWith('re_test_')) {
    throw new Error('Refusing to run with a Resend key that is not a test key');
  }
  const uri = String(process.env.MONGODB_URI || '');
  if (!uri || /mongodb\+srv|mongodb\.net/i.test(uri)) {
    throw new Error('Refusing to run against a remote MongoDB URI');
  }
};
