import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5091';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTSIGNUPE2E01';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretsignupe2e';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_signup_e2e';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001/';
delete process.env.DEV_OTP;
delete process.env.MVP_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment, liveEmailAttemptCount } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const User = (await import('../../src/models/User.js')).default;
const CustomerProfile = (await import('../../src/models/CustomerProfile.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const { SIGNUP_CONFLICT_MESSAGE } = await import('../../src/constants/signupConflict.js');

const PASSWORD = 'Horse-battery-1';
let passed = 0;

const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

const post = async (base, body) => {
  const response = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  return { status: response.status, json };
};

const countUsers = () => User.countDocuments();

await connectDb();
await User.createIndexes();

const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

try {
  const phoneIndex = (await User.collection.indexes()).find((index) => index.name === 'phone_unique_present');
  assert.equal(phoneIndex?.unique, true);
  assert.equal(phoneIndex?.partialFilterExpression?.phone?.$gt, '');
  assert.equal(phoneIndex?.partialFilterExpression?.phone?.$type, 'string');
  check('memory server has the desired partial phone index');

  const before = await countUsers();
  assert.equal(before, 0);

  const individual = await post(base, {
    name: '  Aarav Sharma  ',
    email: 'Indiv.User@Example.com',
    phone: '9876543210',
    phoneCountry: 'IN',
    password: PASSWORD,
    confirm: PASSWORD,
    role: 'customer',
  });
  assert.equal(individual.status, 201);
  assert.equal(individual.json.success, true);
  assert.equal(individual.json.requiresVerification, true);
  assert.equal(individual.json.message, 'OTP sent');
  assert.equal(individual.json.user.email, 'indiv.user@example.com');
  assert.equal(individual.json.user.phone, '+919876543210');
  assert.equal(individual.json.user.role, 'customer');
  assert.equal(JSON.stringify(individual.json).includes('confirm'), false);
  assert.equal(JSON.stringify(individual.json).includes(PASSWORD), false);
  const individualUser = await User.findOne({ email: 'indiv.user@example.com' }).lean();
  assert.equal(individualUser.name, 'Aarav Sharma');
  assert.equal(individualUser.phone, '+919876543210');
  assert.equal(individualUser.role, 'customer');
  assert.equal(Object.hasOwn(individualUser, 'providerApprovalStatus'), false);
  assert.equal(Object.hasOwn(individual.json.user, 'providerApprovalStatus'), false);
  const individualProfile = await CustomerProfile.findOne({ userId: individualUser._id }).lean();
  assert.equal(individualProfile.companySize ?? null, null);
  assert.equal(await countUsers(), 1);
  check('individual signup persists E.164 phone and omits company size');

  const enterprise = await post(base, {
    name: 'Northwind Labs',
    email: 'enterprise.user@example.com',
    companySize: '11-50',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(enterprise.status, 201);
  assert.equal(enterprise.json.user.phone ?? '', '');
  const enterpriseUser = await User.findOne({ email: 'enterprise.user@example.com' }).lean();
  assert.equal(enterpriseUser.phone ?? null, null);
  const enterpriseProfile = await CustomerProfile.findOne({ userId: enterpriseUser._id }).lean();
  assert.equal(enterpriseProfile.companySize, '11-50');
  assert.equal(enterpriseProfile.companyName, 'Northwind Labs');
  check('enterprise signup stores company size on the customer profile');

  const secondEnterprise = await post(base, {
    name: 'Second Labs',
    email: 'enterprise.two@example.com',
    companySize: '1-10',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(secondEnterprise.status, 201);
  const omittedPhones = await User.countDocuments({ phone: { $exists: false } });
  assert.equal(omittedPhones >= 2, true);
  check('a second enterprise account can omit phone');

  // Smallest valid PNG signature + IHDR chunk; content validation only reads magic bytes.
  const avatarPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
    'base64',
  ).toString('base64');

  const providerBody = {
    name: 'Priya Nair',
    email: 'provider.user@example.com',
    phone: '+14155552671',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'provider',
    categories: ['Mobile App Development'],
    subCategories: ['Flutter'],
    skills: ['Figma'],
    title: 'Mobile App Developer',
    location: 'Pune',
    bio: 'Flutter apps for early-stage product teams.',
    certifications: [{ name: 'Flutter Development', issuer: 'Google', year: '2022' }],
    education: [{ degree: 'B.Tech', institution: 'Pune University', year: '2020' }],
    portfolioUrl: 'https://example.com/portfolio',
    githubUrl: 'https://github.com/priya',
    hourlyPricing: { enabled: true, rate: 900, currency: 'INR' },
    projectPricingEnabled: true,
    avatar: { fileName: 'priya.png', mimeType: 'image/png', dataBase64: avatarPng },
  };
  const provider = await post(base, providerBody);
  assert.equal(provider.status, 201, JSON.stringify(provider.json));
  assert.equal(provider.json.requiresVerification, true);
  assert.equal(provider.json.user.phone ?? '', '');
  const providerUser = await User.findOne({ email: 'provider.user@example.com' }).lean();
  const providerProfile = await ProviderProfile.findOne({ userId: providerUser._id }).lean();
  assert.equal(providerProfile, null);
  assert.equal(providerUser.phone ?? '', '');
  assert.equal(providerUser.role, 'provider');
  assert.equal(providerUser.isVerified, false);
  assert.equal(providerUser.providerApprovalStatus ?? null, null);
  assert.equal(Object.hasOwn(providerUser, 'providerApprovalStatus'), false);
  assert.equal(Object.hasOwn(provider.json.user, 'providerApprovalStatus'), false);
  check('provider signup creates a user only and needs no admin approval');

  const missingAvatar = await post(base, {
    ...providerBody,
    email: 'no.avatar@example.com',
    phone: '9876543399',
    avatar: undefined,
  });
  assert.equal(missingAvatar.status, 201, JSON.stringify(missingAvatar.json));
  const noAvatarUser = await User.findOne({ email: 'no.avatar@example.com' }).lean();
  assert.equal(await ProviderProfile.findOne({ userId: noAvatarUser._id }).lean(), null);
  check('provider signup without a profile picture still creates the user only');

  // SEO and operations categories are judged on delivery, so they sign up
  // without a portfolio or GitHub link.
  const seoProvider = await post(base, {
    ...providerBody,
    email: 'seo.provider@example.com',
    phone: '9876543400',
    categories: ['SEO & Analytics'],
    subCategories: ['Technical SEO'],
    portfolioUrl: undefined,
    githubUrl: undefined,
  });
  assert.equal(seoProvider.status, 201, JSON.stringify(seoProvider.json));
  const seoUser = await User.findOne({ email: 'seo.provider@example.com' }).lean();
  assert.equal(await ProviderProfile.findOne({ userId: seoUser._id }).lean(), null);
  check('provider signup does not create a profile for any category');

  const created = await countUsers();

  const badEmail = await post(base, {
    name: 'Aarav Sharma',
    email: 'not-an-email',
    phone: '9876543211',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(badEmail.status, 400);
  assert.equal(await countUsers(), created);
  check('invalid email does not create an account');

  const badPassword = await post(base, {
    name: 'Aarav Sharma',
    email: 'bad.password@example.com',
    phone: '9876543212',
    phoneCountry: 'IN',
    password: 'password',
    role: 'customer',
  });
  assert.equal(badPassword.status, 400);
  assert.equal(await countUsers(), created);
  check('common password does not create an account');

  const spacedPassword = await post(base, {
    name: 'Aarav Sharma',
    email: 'spaced.password@example.com',
    phone: '9876543220',
    phoneCountry: 'IN',
    password: 'Correct horse-1',
    role: 'customer',
  });
  assert.equal(spacedPassword.status, 400);
  assert.equal(await countUsers(), created);
  check('password with whitespace does not create an account');

  const weakClassPassword = await post(base, {
    name: 'Aarav Sharma',
    email: 'weak.class@example.com',
    phone: '9876543221',
    phoneCountry: 'IN',
    password: 'correct-horse-1',
    role: 'provider',
    categories: ['Website Development'],
    skills: ['Figma'],
  });
  assert.equal(weakClassPassword.status, 400);
  assert.equal(await countUsers(), created);
  check('provider password missing uppercase does not create an account');

  const badPhone = await post(base, {
    name: 'Aarav Sharma',
    email: 'bad.phone@example.com',
    phone: '12',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(badPhone.status, 400);
  assert.equal(await countUsers(), created);
  check('invalid phone does not create an account');

  const missingCompany = await post(base, {
    name: 'Aarav Sharma',
    email: 'missing.size@example.com',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(missingCompany.status, 400);
  assert.equal(await countUsers(), created);
  check('customer without phone or company size does not create an account');

  const duplicate = await post(base, {
    name: 'Aarav Sharma',
    email: 'indiv.user@example.com',
    phone: '9876543213',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.json.message, SIGNUP_CONFLICT_MESSAGE);
  assert.equal(JSON.stringify(duplicate.json).includes('indiv.user@example.com'), false);
  assert.equal(duplicate.json.details ?? null, null);
  assert.equal(await countUsers(), created);
  check('duplicate email returns a generic conflict and creates nothing');

  const shellProvider = async (label, body) => {
    const response = await post(base, {
      name: 'Priya Nair',
      email: `${label}@example.com`,
      phone: '9876543299',
      phoneCountry: 'IN',
      password: PASSWORD,
      role: 'provider',
      ...body,
    });
    assert.equal(response.status, 201, JSON.stringify(response.json));
    const createdUser = await User.findOne({ email: `${label}@example.com` }).lean();
    assert.ok(createdUser);
    assert.equal(await ProviderProfile.findOne({ userId: createdUser._id }).lean(), null);
    assert.equal(createdUser.phone ?? '', '');
  };

  await shellProvider('provider-missing-category', { skills: ['Figma'] });
  check('missing provider category still creates only the user');
  await shellProvider('provider-missing-skills', { categories: ['Website Development'] });
  check('missing provider skills still creates only the user');
  await shellProvider('provider-bad-types', { categories: 'Website Development', skills: 'Figma' });
  check('malformed provider profile fields do not block account creation');

  const extraConfirm = await post(base, {
    name: 'Confirm Strip',
    email: 'confirm.strip@example.com',
    phone: '9876543215',
    phoneCountry: 'IN',
    password: PASSWORD,
    confirm: 'different horse-2',
    role: 'customer',
  });
  assert.equal(extraConfirm.status, 201);
  assert.equal(Object.hasOwn(extraConfirm.json, 'confirm'), false);
  assert.equal(Object.hasOwn(extraConfirm.json.user ?? {}, 'confirm'), false);
  const stripped = await User.findOne({ email: 'confirm.strip@example.com' }).lean();
  assert.equal(stripped.confirm ?? null, null);
  check('a confirm field on the HTTP body is ignored and not stored');

  assert.equal(liveEmailAttemptCount(), 0);
  check('signup did not call the live email transport');

  console.log(`${passed} signup end-to-end checks passed`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
