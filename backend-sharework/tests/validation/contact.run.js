import assert from 'node:assert/strict';
import { signupSchema } from '../../src/validations/auth.validation.js';
import { updateMeSchema } from '../../src/validations/user.validation.js';
import { createGalleryProjectSchema } from '../../src/validations/gallery.validation.js';

const validProviderSignup = {
  name: 'Aarav Sharma',
  email: 'aarav@sharework.dev',
  password: 'Correct-horse-1',
  role: 'provider',
  phone: '9876543210',
  categories: ['Website Development'],
  skills: ['React JS'],
};

const validGalleryProject = {
  title: 'Portfolio website',
  description: 'A completed project with a short public description.',
  liveUrl: 'https://example.com/project',
  categories: ['Website Development'],
  providerId: '507f1f77bcf86cd799439011',
  thumbnailFileId: null,
};

assert.equal(signupSchema.safeParse(validProviderSignup).success, true);
assert.equal(
  signupSchema.safeParse({ ...validProviderSignup, skills: ['person@example.com'] }).success,
  false,
);
assert.equal(
  updateMeSchema.safeParse({ bio: 'Contact me at person at example dot com' }).success,
  false,
);
assert.equal(updateMeSchema.safeParse({ portfolioUrl: 'https://github.com/example' }).success, true);
assert.equal(updateMeSchema.safeParse({ portfolioUrl: 'https://linkedin.com/in/example' }).success, false);
assert.equal(createGalleryProjectSchema.safeParse(validGalleryProject).success, true);
assert.equal(
  createGalleryProjectSchema.safeParse({
    ...validGalleryProject,
    liveUrl: 'https://linkedin.com/in/example',
  }).success,
  false,
);

console.log('contact validation checks passed');
