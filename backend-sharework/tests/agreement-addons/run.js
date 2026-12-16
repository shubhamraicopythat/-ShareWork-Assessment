import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5058';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTAGREEMENTADDONS';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretagreementaddons';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_agreement_addons';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment } = await import('../../src/services/email/liveTransport.js');
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { packagesForCategory } = await import('../../src/constants/gigPackages.js');
const Conversation = (await import('../../src/models/Conversation.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const ProviderAddon = (await import('../../src/models/ProviderAddon.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { approveAgreement, createAgreement, createConversation } = await import(
  '../../src/services/conversation.service.js'
);
const {
  decideAgreementAddon,
  listAgreementAddons,
  requestAgreementAddon,
  withdrawAgreementAddon,
} = await import('../../src/services/agreementAddon.service.js');
const {
  archiveProviderAddon,
  createProviderAddon,
  listProviderAddons,
  updateProviderAddon,
} = await import('../../src/services/providerAddon.service.js');
const {
  agreementTotalPrice,
  hasPendingAddonRequests,
  projectAddonSnapshot,
} = await import('../../src/utils/agreementPricing.js');
const { createAgreementAddonSchema } = await import(
  '../../src/validations/conversation.validation.js'
);

let seq = 0;
const nextPhone = () => `9${String(++seq).padStart(9, '0')}`;

const makeUser = (role) =>
  User.create({
    name: role === 'customer' ? `Customer ${seq + 1}` : `Provider ${seq + 1}`,
    email: `${role}-${seq + 1}-${Date.now()}@sharework.test`,
    phone: nextPhone(),
    passwordHash: 'hash',
    role,
    isVerified: true,
  });

const makeGig = (providerId, category) =>
  Gig.create({
    providerId,
    title: `${category} gig`,
    category,
    description: `Deterministic ${category} gig for the agreement add-on test.`,
    packages: [
      {
        name: 'Fixed price',
        description: 'Fixed price package',
        fixedPrice: packagesForCategory(category)['Fixed price'],
        deliveryDays: 7,
        revisions: 1,
        features: [],
      },
    ],
  });

const asUser = (user) => ({ id: String(user._id), role: user.role });

/** Customer + provider + gig + a pending agreement. */
const openPendingAgreement = async (category = 'Website Development') => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const gig = await makeGig(provider._id, category);
  const { conversation } = await createConversation(asUser(customer), {
    providerId: String(provider._id),
    gigId: String(gig._id),
  });
  const basePrice = packagesForCategory(category)['Fixed price'];
  const { message } = await createAgreement(asUser(provider), conversation.id, {
    title: 'Website build deal',
    scope: 'Build the marketing website with the agreed pages and copy.',
    deliverables: ['Source code', 'Deployment'],
    fixedPrice: basePrice,
    timelineDays: 7,
    revisions: 1,
  });

  return { customer, provider, gig, conversation, agreementId: message.id, basePrice };
};

/** Convenience: find the add-on request row by name on the stored agreement message. */
const requestRow = async (agreementId, name) => {
  const message = await Message.findById(agreementId).lean();
  return (message.agreementData.addons ?? []).find((item) => item.name === name) ?? null;
};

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

await connectDb();

await test('pricing helpers only count approved add-ons', async () => {
  const addons = [
    { status: 'approved', price: 500, quantity: 2 },
    { status: 'requested', price: 900, quantity: 1 },
    { status: 'rejected', price: 400, quantity: 1 },
    { status: 'approved', price: 100, quantity: 1 },
  ];
  assert.equal(agreementTotalPrice({ fixedPrice: 2999, addons }), 2999 + 1000 + 100);
  assert.equal(hasPendingAddonRequests({ addons }), true);
  assert.equal(hasPendingAddonRequests({ addons: [addons[0]] }), false);
  assert.equal(projectAddonSnapshot(addons).length, 2);
});

await test('add-on request payload must be catalog or custom, not both', async () => {
  assert.equal(createAgreementAddonSchema.safeParse({ addonId: '507f1f77bcf86cd799439011' }).success, true);
  assert.equal(
    createAgreementAddonSchema.safeParse({ name: 'Extra page', price: 499 }).success,
    true,
  );
  assert.equal(createAgreementAddonSchema.safeParse({ addonId: '507f1f77bcf86cd799439011', name: 'x', price: 1 }).success, false);
  assert.equal(createAgreementAddonSchema.safeParse({ quantity: 2 }).success, false);
});

await test('provider manages an add-on catalog per category', async () => {
  const provider = await makeUser('provider');
  const other = await makeUser('provider');

  const created = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'Extra page',
    description: 'One additional landing page',
    price: 499,
  });
  assert.equal(created.addon.category, 'Website Development');
  assert.equal(created.addon.isActive, true);

  const second = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'SEO setup',
    price: 999,
  });
  await createProviderAddon(asUser(provider), {
    category: 'Mobile App Development',
    name: 'Push notifications',
    price: 1499,
  });

  const all = await listProviderAddons(asUser(provider));
  assert.equal(all.addons.length, 3);
  const websiteOnly = await listProviderAddons(asUser(provider), { category: 'Website Development' });
  assert.equal(websiteOnly.addons.length, 2);

  const updated = await updateProviderAddon(asUser(provider), created.addon.id, {
    price: 599,
    isActive: false,
  });
  assert.equal(updated.addon.price, 599);
  assert.equal(updated.addon.isActive, false);

  const archived = await archiveProviderAddon(asUser(provider), second.addon.id);
  assert.equal(archived.addon.isActive, false);

  // Another provider cannot touch these rows.
  await assert.rejects(() => updateProviderAddon(asUser(other), created.addon.id, { price: 10 }));
  await assert.rejects(() => archiveProviderAddon(asUser(other), created.addon.id));

  // Customers never get the provider catalog endpoints.
  const customer = await makeUser('customer');
  await assert.rejects(() => listProviderAddons(asUser(customer)));
});

await test('unknown category is rejected when creating an add-on', async () => {
  const provider = await makeUser('provider');
  await assert.rejects(() =>
    createProviderAddon(asUser(provider), {
      category: 'Not A Real Category',
      name: 'Mystery add-on',
      price: 100,
    }),
  );
});

await test('customer sees only active add-ons for the conversation category', async () => {
  const { customer, provider, agreementId, conversation, basePrice } = await openPendingAgreement('Website Development');
  await createProviderAddon(asUser(provider), { category: 'Website Development', name: 'Extra page', price: 499 });
  await createProviderAddon(asUser(provider), { category: 'Mobile App Development', name: 'Push notifications', price: 1499 });
  const hidden = await createProviderAddon(asUser(provider), { category: 'Website Development', name: 'Legacy add-on', price: 100 });
  await archiveProviderAddon(asUser(provider), hidden.addon.id);

  const view = await listAgreementAddons(asUser(customer), conversation.id, agreementId);
  assert.equal(view.category, 'Website Development');
  assert.deepEqual(view.available.map((item) => item.name), ['Extra page']);
  assert.equal(view.canRequest, true);
  assert.equal(view.canDecide, false);
  assert.equal(view.agreement.basePrice, basePrice);
  assert.equal(view.agreement.totalPrice, basePrice);
  assert.equal(view.agreement.addons.length, 0);

  const providerView = await listAgreementAddons(asUser(provider), conversation.id, agreementId);
  assert.equal(providerView.canRequest, false);
  assert.equal(providerView.canDecide, true);
});

await test('catalog request starts pending and does not move the price', async () => {
  const { customer, provider, agreementId, conversation, basePrice } = await openPendingAgreement('Website Development');
  const catalog = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'Extra page',
    price: 499,
  });

  const result = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: catalog.addon.id,
    quantity: 2,
    note: 'Two extra landing pages',
  });

  assert.equal(result.agreement.addonTotal, 0);
  assert.equal(result.agreement.totalPrice, basePrice);
  const row = result.agreement.addons.find((item) => item.name === 'Extra page');
  assert.equal(row.status, 'requested');
  assert.equal(row.kind, 'catalog');
  assert.equal(row.quantity, 2);
  assert.equal(row.lineTotal, 998);
  assert.equal(row.requestedBy, String(customer._id));

  // Same add-on twice while undecided is refused.
  await assert.rejects(() =>
    requestAgreementAddon(asUser(customer), conversation.id, agreementId, { addonId: catalog.addon.id }),
  );

  // A provider cannot request add-ons on their own agreement.
  await assert.rejects(() =>
    requestAgreementAddon(asUser(provider), conversation.id, agreementId, { addonId: catalog.addon.id }),
  );
});

await test('provider approval updates the agreement price and rejection does not', async () => {
  const { customer, provider, agreementId, conversation, basePrice } = await openPendingAgreement('Mobile App Development');
  const catalog = await createProviderAddon(asUser(provider), {
    category: 'Mobile App Development',
    name: 'Push notifications',
    price: 1499,
  });

  const requested = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: catalog.addon.id,
  });
  const approvedId = requested.agreement.addons[0].id;

  const approved = await decideAgreementAddon(asUser(provider), conversation.id, agreementId, approvedId, {
    decision: 'approve',
  });
  assert.equal(approved.agreement.addonTotal, 1499);
  assert.equal(approved.agreement.totalPrice, basePrice + 1499);

  // Deciding twice fails.
  await assert.rejects(() =>
    decideAgreementAddon(asUser(provider), conversation.id, agreementId, approvedId, { decision: 'reject' }),
  );

  const custom = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    name: 'Custom analytics dashboard',
    description: 'One extra charting screen',
    price: 2500,
    note: 'Needed for the launch',
  });
  const customRow = custom.agreement.addons.find((item) => item.kind === 'custom');
  assert.equal(customRow.name, 'Custom analytics dashboard');
  assert.equal(customRow.price, 2500);
  assert.equal(custom.agreement.totalPrice, basePrice + 1499);

  const rejected = await decideAgreementAddon(
    asUser(provider),
    conversation.id,
    agreementId,
    customRow.id,
    { decision: 'reject', note: 'Out of scope for this timeline' },
  );
  const rejectedRow = rejected.agreement.addons.find((item) => item.id === customRow.id);
  assert.equal(rejectedRow.status, 'rejected');
  assert.equal(rejectedRow.decisionNote, 'Out of scope for this timeline');
  assert.equal(rejected.agreement.totalPrice, basePrice + 1499);

  // Rejected rows do not block the confirmed agreement.
  assert.equal(hasPendingAddonRequests(rejected.agreement), false);
});

await test('customer can withdraw a pending request; approved rows cannot be withdrawn', async () => {
  const { customer, provider, agreementId, conversation, basePrice } = await openPendingAgreement('Website Development');
  const catalog = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'Copywriting',
    price: 800,
  });

  const requested = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: catalog.addon.id,
  });
  const requestId = requested.agreement.addons[0].id;

  const withdrawn = await withdrawAgreementAddon(asUser(customer), conversation.id, agreementId, requestId);
  assert.equal(withdrawn.agreement.addons[0].status, 'withdrawn');
  assert.equal(withdrawn.agreement.totalPrice, basePrice);

  await assert.rejects(() =>
    decideAgreementAddon(asUser(provider), conversation.id, agreementId, requestId, { decision: 'approve' }),
  );

  // A withdrawn request may be asked again.
  const again = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: catalog.addon.id,
  });
  const againId = again.agreement.addons.find((item) => item.status === 'requested').id;
  await decideAgreementAddon(asUser(provider), conversation.id, agreementId, againId, { decision: 'approve' });
  await assert.rejects(() => withdrawAgreementAddon(asUser(customer), conversation.id, agreementId, againId));
});

await test('confirming is blocked while a request is pending, then charges the total', async () => {
  const { customer, provider, agreementId, conversation, basePrice } = await openPendingAgreement('Website Development');
  const catalog = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'Extra page',
    price: 499,
  });

  const requested = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: catalog.addon.id,
    quantity: 2,
  });
  const requestId = requested.agreement.addons[0].id;
  const total = basePrice + 998;

  await assert.rejects(
    () => approveAgreement(asUser(customer), conversation.id, agreementId),
    (error) => error?.details?.code === 'ADDON_REQUESTS_PENDING',
  );

  await decideAgreementAddon(asUser(provider), conversation.id, agreementId, requestId, {
    decision: 'approve',
  });

  const { project, message } = await approveAgreement(asUser(customer), conversation.id, agreementId);
  assert.equal(message.agreement.totalPrice, total);
  assert.equal(project.fixedPrice, total);
  assert.equal(project.basePrice, basePrice);
  assert.equal(project.escrow.amount, total);
  assert.equal(project.addons.length, 1);
  assert.equal(project.addons[0].name, 'Extra page');
  assert.equal(project.addons[0].quantity, 2);

  // Add-ons are locked once the agreement is confirmed.
  await assert.rejects(() =>
    requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
      name: 'Late addition',
      price: 100,
    }),
  );
  await assert.rejects(() =>
    decideAgreementAddon(asUser(provider), conversation.id, agreementId, requestId, { decision: 'reject' }),
  );
});

await test('add-on access is limited to conversation participants', async () => {
  const { agreementId, conversation } = await openPendingAgreement('Website Development');
  const stranger = await makeUser('customer');
  await assert.rejects(() => listAgreementAddons(asUser(stranger), conversation.id, agreementId));
  await assert.rejects(() =>
    requestAgreementAddon(asUser(stranger), conversation.id, agreementId, { name: 'Sneaky', price: 1 }),
  );
});

await test('custom add-on text is moderated like chat', async () => {
  const { customer, agreementId, conversation } = await openPendingAgreement('Website Development');

  await assert.rejects(
    () =>
      requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
        name: 'Call me on 9876543210',
        price: 100,
      }),
    (error) => error?.details?.code === 'LEAKAGE_BLOCKED',
  );

  assert.equal(await requestRow(agreementId, 'Call me on 9876543210'), null);
  const conversationRow = await Conversation.findById(conversation.id).lean();
  assert.equal(conversationRow.isBlocked, true);
});

await test('provider add-ons are removed from the catalog view when archived', async () => {
  const provider = await makeUser('provider');
  const addon = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'One-off animation',
    price: 700,
  });
  await archiveProviderAddon(asUser(provider), addon.addon.id);

  const rows = await ProviderAddon.find({ providerId: provider._id }).lean();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].isActive, false);
});

await test('one-off add-ons cannot be requested in multiples', async () => {
  const { customer, provider, agreementId, conversation } = await openPendingAgreement('Website Development');
  const oneOff = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'WhatsApp Integration',
    price: 799,
  });
  const repeatable = await createProviderAddon(asUser(provider), {
    category: 'Website Development',
    name: 'Extra Landing Page',
    price: 2499,
  });

  await assert.rejects(
    () =>
      requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
        addonId: oneOff.addon.id,
        quantity: 3,
      }),
    (error) => error.statusCode === 400,
  );

  const single = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: oneOff.addon.id,
  });
  assert.equal(single.agreement.addons[0].quantity, 1);

  const extra = await requestAgreementAddon(asUser(customer), conversation.id, agreementId, {
    addonId: repeatable.addon.id,
    quantity: 3,
  });
  const row = extra.agreement.addons.find((item) => item.name === 'Extra Landing Page');
  assert.equal(row.quantity, 3);
  assert.equal(row.lineTotal, 7497);
});

await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('all agreement-addon tests passed');
