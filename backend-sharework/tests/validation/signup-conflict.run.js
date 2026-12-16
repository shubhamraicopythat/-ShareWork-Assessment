import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIGNUP_CONFLICT_MESSAGE } from '../../src/constants/signupConflict.js';

const errorHandlerSource = readFileSync(new URL('../../src/middlewares/errorHandler.js', import.meta.url), 'utf8');
const authSource = readFileSync(new URL('../../src/services/auth.service.js', import.meta.url), 'utf8');

assert.match(authSource, /SIGNUP_CONFLICT_MESSAGE/);
assert.equal(authSource.includes('Email already registered'), false);
assert.equal(authSource.includes('Phone already registered'), false);
assert.match(authSource, /message: 'OTP sent'/);
assert.equal(authSource.includes('No account found'), false);

assert.match(errorHandlerSource, /SIGNUP_CONFLICT_MESSAGE/);
assert.equal(errorHandlerSource.includes('Email already registered'), false);
assert.equal(errorHandlerSource.includes('Phone already registered'), false);
assert.equal(errorHandlerSource.includes('err.keyValue'), true);

const { errorHandler } = await import('../../src/middlewares/errorHandler.js');

const capture = (err) => {
  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  errorHandler(err, {}, res, () => undefined);
  return res;
};

for (const key of ['email', 'phone']) {
  const response = capture({
    code: 11000,
    keyPattern: { [key]: 1 },
    keyValue: { [key]: key === 'email' ? 'person@sharework.dev' : '+919876543210' },
  });
  assert.equal(response.statusCode, 409);
  assert.equal(response.body.message, SIGNUP_CONFLICT_MESSAGE);
  assert.equal(response.body.details, undefined);
  const serialized = JSON.stringify(response.body);
  assert.equal(serialized.includes('person@sharework.dev'), false);
  assert.equal(serialized.includes('+919876543210'), false);
  assert.equal(serialized.includes(key), false);
}

const other = capture({
  code: 11000,
  keyPattern: { slug: 1 },
  keyValue: { slug: 'website' },
});
assert.equal(other.statusCode, 409);
assert.equal(other.body.message, 'Duplicate value');

console.log('ok signup conflict');
