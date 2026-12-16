import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5097';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-gallery.example.com/';
process.env.CORS_ORIGIN = 'https://sharework-gallery.example.com';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTGALLERY001';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretgallery';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_gallery';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001/';
process.env.DEV_OTP = '592841';
process.env.STORAGE_PROVIDER = 'mongodb';
delete process.env.MVP_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const User = (await import('../../src/models/User.js')).default;
const GalleryProject = (await import('../../src/models/GalleryProject.js')).default;
const GalleryLike = (await import('../../src/models/GalleryLike.js')).default;
const StoredFile = (await import('../../src/models/StoredFile.js')).default;
const { hashPassword } = await import('../../src/utils/password.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');

const PASSWORD = 'Horse-battery-1';
let passed = 0;

const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

const request = async (base, path, { method = 'GET', token, body, form } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : form,
  });
  const contentType = response.headers.get('content-type') || '';
  const json = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : {};
  return { status: response.status, json, headers: response.headers, response };
};

await connectDb();
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

const passwordHash = await hashPassword(PASSWORD);

try {
  const admin = await User.create({
    name: 'Gallery Admin',
    email: 'gallery.admin@example.com',
    passwordHash,
    role: 'admin',
    isVerified: true,
  });
  const provider = await User.create({
    name: 'Priya Nair',
    email: 'gallery.provider@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    providerApprovalStatus: 'approved',
    avatar: 'https://cdn.example.com/priya.png',
  });
  const pendingProvider = await User.create({
    name: 'Pending Provider',
    email: 'gallery.pending@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    providerApprovalStatus: 'pending',
  });
  const customerOne = await User.create({
    name: 'Aarav Sharma',
    email: 'gallery.customer.one@example.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const customerTwo = await User.create({
    name: 'Meera Iyer',
    email: 'gallery.customer.two@example.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });

  const adminToken = signAccessToken(admin);
  const providerToken = signAccessToken(provider);
  const customerOneToken = signAccessToken(customerOne);
  const customerTwoToken = signAccessToken(customerTwo);

  // ---- URL and reference validation ---------------------------------------
  const invalidScheme = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Unsafe project',
      liveUrl: 'javascript:alert(1)',
      categories: ['Website Development'],
      providerId: String(provider._id),
    },
  });
  assert.equal(invalidScheme.status, 400);

  const dataScheme = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Unsafe project',
      liveUrl: 'data:text/html,<script>alert(1)</script>',
      categories: ['Website Development'],
      providerId: String(provider._id),
    },
  });
  assert.equal(dataScheme.status, 400);

  const badCategory = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Bad category project',
      liveUrl: 'https://example.com/work',
      categories: ['Not A Real Category'],
      providerId: String(provider._id),
    },
  });
  assert.equal(badCategory.status, 400);

  const badProvider = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Bad provider project',
      liveUrl: 'https://example.com/work',
      categories: ['Website Development'],
      providerId: '000000000000000000000000',
    },
  });
  assert.equal(badProvider.status, 400);

  const pendingProviderProject = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Pending provider project',
      liveUrl: 'https://example.com/pending',
      categories: ['Website Development'],
      providerId: String(pendingProvider._id),
    },
  });
  assert.equal(pendingProviderProject.status, 400);
  check('gallery rejects unsafe URLs, unknown categories, and unavailable providers');

  // Admin-only route guards.
  const customerAdminAttempt = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: customerOneToken,
    body: {
      title: 'Customer project',
      liveUrl: 'https://example.com/work',
      categories: ['Website Development'],
      providerId: String(provider._id),
    },
  });
  const providerAdminAttempt = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: providerToken,
    body: {
      title: 'Provider project',
      liveUrl: 'https://example.com/work',
      categories: ['Website Development'],
      providerId: String(provider._id),
    },
  });
  assert.equal(customerAdminAttempt.status, 403);
  assert.equal(providerAdminAttempt.status, 403);

  const adminListUnauthorized = await request(base, '/api/admin/gallery/projects');
  assert.equal(adminListUnauthorized.status, 401);
  check('only admins can manage gallery projects');

  // ---- Thumbnail upload ---------------------------------------------------
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=',
    'base64',
  );
  const thumbnailForm = new FormData();
  thumbnailForm.append('thumbnail', new Blob([png], { type: 'image/png' }), 'project.png');
  const uploaded = await request(base, '/api/admin/gallery/uploads/thumbnail', {
    method: 'POST',
    token: adminToken,
    form: thumbnailForm,
  });
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.json));
  assert.equal(uploaded.json.file.mimeType, 'image/png');
  assert.equal(uploaded.json.file.url.startsWith('/api/files/'), true);
  const thumbnailFileId = uploaded.json.file.id;

  const thumbnailRead = await fetch(`${base}${uploaded.json.file.url}`);
  assert.equal(thumbnailRead.status, 200);
  assert.equal(thumbnailRead.headers.get('content-type'), 'image/png');
  assert.equal(thumbnailRead.headers.get('cross-origin-resource-policy'), 'cross-origin');
  check('admin can upload and publicly serve a gallery thumbnail');

  // ---- Create and publish -------------------------------------------------
  const created = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Northwind Commerce',
      description: 'A headless storefront with a custom checkout.',
      liveUrl: 'https://northwind.example.com',
      categories: ['Website Development', 'UI/UX Design'],
      providerId: String(provider._id),
      thumbnailFileId,
      displayOrder: 2,
      featured: true,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.equal(created.json.project.status, 'unpublished');
  assert.equal(created.json.project.provider.name, 'Priya Nair');
  assert.equal(created.json.project.provider.avatar, 'https://cdn.example.com/priya.png');
  assert.equal(created.json.project.providerId, String(provider._id));
  assert.equal(created.json.project.likesCount, 0);
  assert.equal(created.json.project.thumbnail.id, thumbnailFileId);
  const projectId = created.json.project.id;

  const hiddenList = await request(base, '/api/gallery/projects', {
    token: customerOneToken,
  });
  assert.equal(hiddenList.status, 200);
  assert.equal(hiddenList.json.total, 0);

  const hiddenDetail = await request(base, `/api/gallery/projects/${projectId}`, {
    token: customerOneToken,
  });
  assert.equal(hiddenDetail.status, 404);

  const adminDetailHidden = await request(base, `/api/gallery/projects/${projectId}`, {
    token: adminToken,
  });
  assert.equal(adminDetailHidden.status, 200);

  const published = await request(base, `/api/admin/gallery/projects/${projectId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'published' },
  });
  assert.equal(published.status, 200);
  assert.equal(published.json.project.status, 'published');

  const publicList = await request(base, '/api/gallery/projects', {
    token: customerOneToken,
  });
  assert.equal(publicList.status, 200);
  assert.equal(publicList.json.total, 1);
  assert.equal(publicList.json.projects[0].title, 'Northwind Commerce');
  assert.equal(publicList.json.projects[0].likesCount, 0);
  assert.equal(publicList.json.projects[0].likedByMe, false);
  assert.equal(publicList.json.projects[0].provider.name, 'Priya Nair');
  assert.equal(publicList.json.projects[0].thumbnail.url, `/api/files/${thumbnailFileId}`);
  check('unpublished projects stay hidden and publishing exposes the project');

  const filteredByCategory = await request(
    base,
    '/api/gallery/projects?category=UI%2FUX%20Design',
    { token: customerOneToken },
  );
  assert.equal(filteredByCategory.json.total, 1);
  const filteredWrongCategory = await request(base, '/api/gallery/projects?category=App', {
    token: customerOneToken,
  });
  assert.equal(filteredWrongCategory.json.total, 0);
  const searched = await request(base, '/api/gallery/projects?q=northwind', {
    token: customerOneToken,
  });
  assert.equal(searched.json.total, 1);
  const searchedMiss = await request(base, '/api/gallery/projects?q=missing', {
    token: customerOneToken,
  });
  assert.equal(searchedMiss.json.total, 0);
  const filteredByProvider = await request(
    base,
    `/api/gallery/projects?provider=${provider._id}`,
    { token: customerOneToken },
  );
  assert.equal(filteredByProvider.json.total, 1);
  check('category, title search, and provider filters work together');

  // ---- Likes --------------------------------------------------------------
  const [firstLike, secondLike] = await Promise.all([
    request(base, `/api/gallery/projects/${projectId}/like`, {
      method: 'POST',
      token: customerOneToken,
    }),
    request(base, `/api/gallery/projects/${projectId}/like`, {
      method: 'POST',
      token: customerOneToken,
    }),
  ]);
  assert.equal(firstLike.status, 200);
  assert.equal(secondLike.status, 200);
  assert.equal(firstLike.json.likesCount, 1);
  assert.equal(secondLike.json.likesCount, 1);
  assert.equal(await GalleryLike.countDocuments({ projectId }), 1);

  const customerTwoLike = await request(base, `/api/gallery/projects/${projectId}/like`, {
    method: 'POST',
    token: customerTwoToken,
  });
  assert.equal(customerTwoLike.json.likesCount, 2);

  const likedList = await request(base, '/api/gallery/liked', {
    token: customerOneToken,
  });
  assert.equal(likedList.status, 200);
  assert.equal(likedList.json.total, 1);
  assert.equal(likedList.json.projects[0].likedByMe, true);
  assert.equal(likedList.json.projects[0].likesCount, 2);

  const likedViaPublicFilter = await request(base, '/api/gallery/projects?liked=true', {
    token: customerOneToken,
  });
  assert.equal(likedViaPublicFilter.json.total, 1);

  const publicLikedCount = await request(base, '/api/gallery/projects');
  assert.equal(publicLikedCount.json.projects[0].likesCount, 2);
  assert.equal(publicLikedCount.json.projects[0].likedByMe, false);
  assert.equal(JSON.stringify(publicLikedCount.json).includes('gallery.customer'), false);
  assert.equal(JSON.stringify(publicLikedCount.json).includes('passwordHash'), false);
  check('likes are unique per customer and public counts never expose customer data');

  const providerLike = await request(base, `/api/gallery/projects/${projectId}/like`, {
    method: 'POST',
    token: providerToken,
  });
  const unauthLike = await request(base, `/api/gallery/projects/${projectId}/like`, {
    method: 'POST',
  });
  assert.equal(providerLike.status, 403);
  assert.equal(unauthLike.status, 401);

  const unliked = await request(base, `/api/gallery/projects/${projectId}/like`, {
    method: 'DELETE',
    token: customerOneToken,
  });
  const unlikedAgain = await request(base, `/api/gallery/projects/${projectId}/like`, {
    method: 'DELETE',
    token: customerOneToken,
  });
  assert.equal(unliked.status, 200);
  assert.equal(unliked.json.likesCount, 1);
  assert.equal(unlikedAgain.json.likesCount, 1);
  const emptyLikedList = await request(base, '/api/gallery/liked', {
    token: customerOneToken,
  });
  assert.equal(emptyLikedList.json.total, 0);
  check('like and unlike are idempotent and favourites stay per customer');

  // ---- Second project, ordering, pagination -------------------------------
  const second = await request(base, '/api/admin/gallery/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Atlas Analytics',
      liveUrl: 'https://atlas.example.com',
      categories: ['Mobile App Development'],
      providerId: String(provider._id),
      status: 'published',
      displayOrder: 1,
    },
  });
  assert.equal(second.status, 201);
  assert.equal(second.json.project.status, 'published');

  const pageOne = await request(base, '/api/gallery/projects?limit=1&page=1');
  const pageTwo = await request(base, '/api/gallery/projects?limit=1&page=2');
  assert.equal(pageOne.json.total, 2);
  assert.equal(pageOne.json.projects.length, 1);
  assert.equal(pageOne.json.hasMore, true);
  assert.equal(pageTwo.json.projects.length, 1);
  assert.equal(pageOne.json.projects[0].id !== pageTwo.json.projects[0].id, true);
  check('public gallery paginates without returning every project');

  const updated = await request(base, `/api/admin/gallery/projects/${second.json.project.id}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      title: 'Atlas Analytics Suite',
      categories: ['Mobile App Development', 'AI Chatbots'],
      description: 'Analytics workspace.',
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.project.title, 'Atlas Analytics Suite');
  assert.deepEqual(updated.json.project.categories, ['Mobile App Development', 'AI Chatbots']);

  const stats = await request(base, '/api/admin/gallery/stats', { token: adminToken });
  assert.equal(stats.status, 200);
  assert.equal(stats.json.stats.total, 2);
  assert.equal(stats.json.stats.published, 2);
  assert.equal(stats.json.stats.likes, 1);
  check('admin updates and stats reflect gallery state');

  // ---- Provider deletion stays graceful -----------------------------------
  await User.deleteOne({ _id: provider._id });
  const afterProviderDelete = await request(base, '/api/gallery/projects');
  assert.equal(afterProviderDelete.status, 200);
  assert.equal(afterProviderDelete.json.projects.length, 2);
  assert.equal(
    afterProviderDelete.json.projects.every(
      (project) => project.provider === null && project.providerUnavailable === true,
    ),
    true,
  );
  check('a deleted provider does not break the public gallery');

  // ---- Delete and unpublish guards ----------------------------------------
  const unpublish = await request(
    base,
    `/api/admin/gallery/projects/${second.json.project.id}/status`,
    { method: 'PATCH', token: adminToken, body: { status: 'unpublished' } },
  );
  assert.equal(unpublish.status, 200);
  const hiddenAfterUnpublish = await request(
    base,
    `/api/gallery/projects/${second.json.project.id}`,
  );
  assert.equal(hiddenAfterUnpublish.status, 404);

  const deleted = await request(base, `/api/admin/gallery/projects/${projectId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleted.status, 200);
  assert.equal(await GalleryProject.countDocuments({ _id: projectId }), 0);
  assert.equal(await GalleryLike.countDocuments({ projectId }), 0);
  assert.equal(await StoredFile.countDocuments({ _id: thumbnailFileId }), 0);

  const deletedDetail = await request(base, `/api/gallery/projects/${projectId}`);
  assert.equal(deletedDetail.status, 404);
  check('unpublish hides a project and delete removes likes and thumbnail files');

  console.log(`\n${passed} gallery checks passed`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
