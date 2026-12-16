import assert from 'node:assert/strict';

const { renderEmail } = await import('../../src/services/email/render.js');
const { renderDetailEmail, renderNoticeEmail, renderOtpEmail } = await import(
  '../../src/services/email/documents.js'
);
const { CUSTOMER_EMAIL_THEME, PROVIDER_EMAIL_THEME } = await import('../../src/services/email/theme.js');

let failed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || 'failed');
  }
};

const accents = [CUSTOMER_EMAIL_THEME.bar, PROVIDER_EMAIL_THEME.bar, '#1DBF73'];

await test('escapes user content and omits a missing button', () => {
  const mail = renderEmail({
    role: 'customer',
    subject: 'Subject <raw>',
    eyebrow: 'Label <x>',
    heading: 'Head & Co',
    paragraphs: ['Hello <script> & "quote"'],
    rows: [['Name', `Ann & <script>`]],
    href: '',
    cta: 'Review request',
  });
  assert.equal(mail.html.includes('<script>'), false);
  assert.equal(mail.html.includes('&lt;script&gt;'), true);
  assert.equal(mail.html.includes('Ann &amp;'), true);
  assert.equal(mail.html.includes('&quot;quote&quot;'), true);
  assert.equal(mail.html.includes('Head &amp; Co'), true);
  assert.equal(mail.html.includes('href='), false);
  assert.equal(mail.html.includes('Review request'), false);
  assert.equal(mail.text.includes('Ann & <script>'), true);
  assert.equal(mail.text.includes('Review request'), false);
  assert.equal(mail.subject.includes('\n'), false);
});

await test('customer, provider, and neutral accents stay limited', () => {
  const customer = renderEmail({ role: 'customer', subject: 'C', eyebrow: 'Customer', paragraphs: ['Body'] });
  const provider = renderEmail({ role: 'provider', subject: 'P', eyebrow: 'Provider', paragraphs: ['Body'] });
  const admin = renderEmail({ role: 'admin', subject: 'A', eyebrow: 'Admin', paragraphs: ['Body'] });
  const missing = renderEmail({ subject: 'N', eyebrow: 'Neutral', paragraphs: ['Body'] });
  const unexpected = renderEmail({ role: 'owner', subject: 'U', eyebrow: 'Other', paragraphs: ['Body'] });

  assert.equal(customer.html.includes('background:#2563EB'), true);
  assert.equal(customer.html.includes('#1E40AF'), true);
  assert.equal(customer.html.includes('#16A34A'), false);
  assert.equal(provider.html.includes('background:#16A34A'), true);
  assert.equal(provider.html.includes('#166534'), true);
  assert.equal(provider.html.includes('#2563EB'), false);
  for (const mail of [admin, missing, unexpected]) {
    assert.equal(mail.html.includes('#2563EB'), false);
    assert.equal(mail.html.includes('#16A34A'), false);
    assert.equal(mail.html.includes('#1E40AF'), false);
    assert.equal(mail.html.includes('#166534'), false);
  }
  for (const mail of [customer, provider, admin, missing, unexpected]) {
    assert.equal(mail.html.includes('lang="en"'), true);
    assert.equal(mail.html.includes('background:#111111'), true);
    assert.equal(mail.html.includes('#1DBF73'), false);
    assert.equal(mail.text.includes('Automated notification from ShareWork.'), true);
  }
});

await test('otp html and text share the sentence and have no link', () => {
  const verify = renderOtpEmail({ purpose: 'verify', otp: '123456', minutes: 10, role: 'customer' });
  const reset = renderOtpEmail({ purpose: 'reset', otp: '654321', minutes: 10, role: 'provider' });
  const unknown = renderOtpEmail({ purpose: 'verify', otp: '111222', minutes: 10 });
  const sentence = 'It expires in 10 minutes. If you did not request this, ignore this email.';

  assert.equal(verify.subject, 'ShareWork verification code');
  assert.equal(verify.html.includes('Verify your email'), true);
  assert.equal(verify.html.includes('123456'), true);
  assert.equal(verify.html.includes(sentence), true);
  assert.equal(verify.text.includes('Your ShareWork verification code is 123456.'), true);
  assert.equal(verify.text.includes(sentence), true);
  assert.equal(verify.text.includes('Code: 123456'), true);
  assert.equal(verify.html.includes('href='), false);
  assert.equal(verify.html.includes('#EFF6FF'), true);
  assert.equal(verify.html.includes('#16A34A'), false);

  assert.equal(reset.subject, 'ShareWork password reset code');
  assert.equal(reset.html.includes('Reset your password'), true);
  assert.equal(reset.text.includes('Your ShareWork password reset code is 654321.'), true);
  assert.equal(reset.html.includes('#F0FDF4'), true);
  assert.equal(reset.html.includes('#2563EB'), false);
  assert.equal(reset.html.includes('href='), false);

  assert.equal(unknown.html.includes('#2563EB'), false);
  assert.equal(unknown.html.includes('#16A34A'), false);
  for (const hex of accents) assert.equal(unknown.html.includes(hex), false);
});

await test('notice and detail documents keep copy out of the button when no url is set', () => {
  const notice = renderNoticeEmail({
    role: 'provider',
    subject: 'You Have a New Message on ShareWork!',
    eyebrow: 'New message',
    heading: 'You have a new message',
    body: 'Hey there! A customer has started a conversation with you on ShareWork. Log in to view their message and respond.',
    href: 'https://thesharework.com/?conversation=507f1f77bcf86cd799439011',
    cta: 'Open ShareWork',
  });
  assert.equal(notice.html.includes('secret-brief.pdf'), false);
  assert.equal(notice.text.includes('Hey there! A customer has started a conversation with you on ShareWork.'), true);
  assert.equal(notice.text.includes('Open ShareWork: https://thesharework.com/?conversation=507f1f77bcf86cd799439011'), true);
  assert.equal(notice.html.includes('background:#16A34A'), true);
  assert.equal(notice.html.includes('background:#111111'), true);

  const detail = renderDetailEmail({
    subject: 'New Connection Request 507f1f77bcf86cd799439011 — ShareWork',
    eyebrow: 'New connection request',
    paragraphs: ['An Admin Panel link is not configured for this environment.'],
    rows: [['Customer', 'Ann & <script>']],
    href: '',
    cta: 'Review request',
  });
  assert.equal(detail.html.includes('Review request'), false);
  assert.equal(detail.html.includes('&lt;script&gt;'), true);
  assert.equal(detail.text.includes('An Admin Panel link is not configured'), true);
  assert.equal(detail.html.includes('#2563EB'), false);
  assert.equal(detail.html.includes('#16A34A'), false);
});

await test('otp payload can be handed to a stub transport', async () => {
  const rendered = renderOtpEmail({ purpose: 'reset', otp: '424242', minutes: 10, role: 'admin' });
  const captured = [];
  const transport = async (payload) => {
    captured.push(payload);
    return { data: { id: 'stub' }, error: null };
  };
  await transport({
    to: ['person@example.com'],
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  assert.equal(captured.length, 1);
  assert.equal(captured[0].subject, 'ShareWork password reset code');
  assert.equal(captured[0].html.includes('424242'), true);
  assert.equal(captured[0].text.includes('424242'), true);
  assert.equal(captured[0].html.includes('href='), false);
  assert.equal(captured[0].html.includes('#2563EB'), false);
  assert.equal(captured[0].html.includes('#16A34A'), false);
});

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('email render tests passed');
