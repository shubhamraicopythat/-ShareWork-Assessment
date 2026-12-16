import fs from 'node:fs';

const path = new URL('../src/services/auth.service.js', import.meta.url);
let source = fs.readFileSync(path, 'utf8');

const next = source.replace(
  /const voidOtpEmail = \(email, otp, purpose\) => \{[\s\S]*?\n\};/,
  `const voidOtpEmail = (email, otp, purpose) => {
  // Failures are logged inside sendOtpEmail; swallow to avoid unhandled rejections.
  void sendOtpEmail(email, otp, purpose).catch(() => undefined);
};`,
);

if (next === source) {
  console.error('voidOtpEmail block not replaced');
  process.exit(1);
}

if (next.includes('env.NODE_ENV')) {
  console.error('env.NODE_ENV still present in auth.service.js unexpected places?');
}

fs.writeFileSync(path, next);
console.log('patched voidOtpEmail');
