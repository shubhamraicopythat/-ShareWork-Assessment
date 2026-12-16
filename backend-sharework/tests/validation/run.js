import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { loginSchema, providerCompletionSchema, resetPasswordSchema, signupSchema } from '../../src/validations/auth.validation.js';
import { newPasswordIssue, PASSWORD_POLICY_MESSAGE, utf8Size } from '../../src/validations/passwordPolicy.js';
import { normalizePhone, phoneLookupValues } from '../../src/validations/phone.js';

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok ${name}`);
};

const validBase = {
  name: 'Aarav Sharma',
  email: '  Aarav@ShareWork.dev ',
  password: 'Correct-horse-1',
  role: 'customer',
  phone: '9876543210',
  phoneCountry: 'IN',
};

check('email trims and lowercases', () => {
  const parsed = signupSchema.parse(validBase);
  assert.equal(parsed.email, 'aarav@sharework.dev');
});

check('indian national number becomes E.164', () => {
  const parsed = signupSchema.parse(validBase);
  assert.equal(parsed.phone, '+919876543210');
  assert.equal(parsed.phoneCountry, undefined);
});

check('explicit international number ignores the selected country', () => {
  const parsed = normalizePhone('+442071838750', 'IN');
  assert.equal(parsed.ok && parsed.e164, '+442071838750');
  assert.equal(parsed.country, 'GB');
});

check('country code is not duplicated', () => {
  const parsed = normalizePhone('+919876543210', 'US');
  assert.equal(parsed.ok && parsed.e164, '+919876543210');
});

check('malformed phone is rejected', () => {
  const result = signupSchema.safeParse({ ...validBase, phone: '12345' });
  assert.equal(result.success, false);
  assert.equal(result.error.issues.some((issue) => issue.path[0] === 'phone'), true);
});

check('enterprise company size is not a phone number', () => {
  const parsed = signupSchema.parse({
    name: 'Acme Pvt Ltd',
    email: 'team@acme.dev',
    password: 'Correct-horse-1',
    role: 'customer',
    companySize: '1-10',
  });
  assert.equal(parsed.phone, undefined);
  assert.equal(parsed.companySize, '1-10');
});

check('customer without phone or company size is rejected', () => {
  const result = signupSchema.safeParse({
    name: 'Aarav Sharma',
    email: 'aarav@sharework.dev',
    password: 'Correct-horse-1',
    role: 'customer',
  });
  assert.equal(result.success, false);
});

check('provider signup ignores company size and profile fields', () => {
  const parsed = signupSchema.parse({
    ...validBase,
    role: 'provider',
    companySize: '11-50',
    categories: ['Web'],
    phone: '9876543210',
  });
  assert.equal(parsed.role, 'provider');
  assert.equal(parsed.phone, undefined);
  assert.equal(parsed.companySize, undefined);
  assert.equal(parsed.categories, undefined);
});

check('login does not apply the new-password blocklist', () => {
  const parsed = loginSchema.parse({
    email: 'admin@sharework.dev',
    password: 'password',
  });
  assert.equal(parsed.password, 'password');
});

check('signup rejects a common password', () => {
  assert.equal(newPasswordIssue('password'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('Password123!'), PASSWORD_POLICY_MESSAGE);
  const result = signupSchema.safeParse({ ...validBase, password: 'Password123!' });
  assert.equal(result.success, false);
});

check('new passwords reject whitespace and each missing character class', () => {
  assert.equal(newPasswordIssue(''), 'Password is required.');
  assert.equal(newPasswordIssue('Correct horse-1'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('short-pass1'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('correct-horse-1'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('CORRECT-HORSE-1'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('Correct-horse!'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('Correcthorse12'), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue('Correct-horse-1'), null);
});

check('login keeps spaces and accepts a common password', () => {
  const parsed = loginSchema.parse({ email: 'a@sharework.dev', password: ' password ' });
  assert.equal(parsed.password, ' password ');
});

check('provider signup does not require a phone', () => {
  const parsed = signupSchema.parse({
    name: 'Aarav Sharma',
    email: 'provider@sharework.dev',
    password: 'Correct-horse-1',
    role: 'provider',
  });
  assert.equal(parsed.role, 'provider');
  assert.equal(parsed.phone, undefined);
});

check('unknown signup fields are not returned', () => {
  const parsed = signupSchema.parse({ ...validBase, extra: 'ignored' });
  assert.equal(Object.hasOwn(parsed, 'extra'), false);
});

check('signup stores a valid password unchanged', () => {
  const parsed = signupSchema.parse({ ...validBase, password: 'Correct-horse-1' });
  assert.equal(parsed.password, 'Correct-horse-1');
});

check('passwords over 72 UTF-8 bytes are rejected before hashing', () => {
  const prefix = `Aa1!${'b'.repeat(68)}`;
  assert.equal(utf8Size(prefix), 72);
  assert.equal(newPasswordIssue(prefix), null);
  const longer = `${prefix}Z`;
  assert.equal(newPasswordIssue(longer), PASSWORD_POLICY_MESSAGE);
  const multibyte = `Aa1!${'é'.repeat(40)}`;
  assert.ok(multibyte.length < 128);
  assert.ok(utf8Size(multibyte) > 72);
  assert.equal(newPasswordIssue(multibyte), PASSWORD_POLICY_MESSAGE);
  assert.equal(newPasswordIssue(`${'A'.repeat(129)}a1!`), PASSWORD_POLICY_MESSAGE);
  const hash = bcrypt.hashSync(prefix, 4);
  assert.equal(bcrypt.compareSync(longer, hash), true);
});

check('login still accepts a legacy password the new policy rejects', () => {
  const legacy = ['password', 'horse battery-1', 'admin123', `${`Aa1!${'b'.repeat(68)}`}Z`];
  for (const password of legacy) {
    assert.equal(newPasswordIssue(password), PASSWORD_POLICY_MESSAGE);
    const parsed = loginSchema.parse({ email: 'aarav@sharework.dev', password });
    assert.equal(parsed.password, password);
  }
  const hash = bcrypt.hashSync('password', 4);
  assert.equal(bcrypt.compareSync('password', hash), true);
});

check('reset uses the new-password policy for every role', () => {
  const weak = resetPasswordSchema.safeParse({
    email: 'admin@sharework.dev',
    otp: '123456',
    newPassword: 'short',
  });
  assert.equal(weak.success, false);
  const strong = resetPasswordSchema.safeParse({
    email: 'second.admin@sharework.dev',
    otp: '123456',
    newPassword: 'Correct-horse-1',
  });
  assert.equal(strong.success, true);
  assert.equal(strong.data.newPassword, 'Correct-horse-1');
});

check('public signup does not accept an admin role', () => {
  const result = signupSchema.safeParse({ ...validBase, role: 'admin' });
  assert.equal(result.success, false);
});

check('international names are accepted', () => {
  const parsed = signupSchema.parse({ ...validBase, name: "José María O'Neil-Smith" });
  assert.equal(parsed.name, "José María O'Neil-Smith");
});

check('legacy indian digit forms are included in the duplicate lookup', () => {
  const values = phoneLookupValues('+919876543210');
  assert.ok(values.includes('+919876543210'));
  assert.ok(values.includes('9876543210'));
  assert.ok(values.includes('919876543210'));
  assert.ok(values.includes('+91 98765 43210'));
  assert.ok(values.includes('98765 43210'));
  assert.ok(values.includes('+91-9876543210'));
  assert.ok(values.includes('09876543210'));
});

check('empty optional phone is distinct from a malformed phone', () => {
  assert.equal(normalizePhone('').empty, true);
  assert.equal(normalizePhone('123').ok, false);
  assert.equal(normalizePhone('123').empty, false);
});

const providerBase = {
  name: 'Priya Nair',
  email: 'priya@sharework.dev',
  password: 'Correct-horse-1',
  role: 'provider',
  phone: '9876543210',
  phoneCountry: 'IN',
};

check('provider account signup accepts name, email and password only', () => {
  const parsed = signupSchema.parse(providerBase);
  assert.equal(parsed.email, 'priya@sharework.dev');
  assert.equal(parsed.phone, undefined);
  assert.equal(parsed.categories, undefined);
});

check('provider completion rejects a profile that is missing its category', () => {
  const result = providerCompletionSchema.safeParse({
    name: 'Priya Nair',
    phone: '9876543210',
    phoneCountry: 'IN',
    skills: ['Figma'],
  });
  assert.equal(result.success, false);
});

console.log(`${passed} passed`);
assert.ok(passed >= 16);
