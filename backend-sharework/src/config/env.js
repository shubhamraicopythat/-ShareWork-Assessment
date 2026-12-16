import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.resolve(backendRoot, '.env') });
dotenv.config({ path: path.resolve(backendRoot, '..', '.env') });

const PLACEHOLDER_PATTERN = /replace_me|replace_with|changeme|your[_-]?secret/i;

const blankToUndefined = (value) => (value === '' || value === undefined ? undefined : String(value).trim());

const isPublicHostname = (hostname) => {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
    return false;
  }
  return !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host);
};

const PRODUCTION_SECRET_KEYS = Object.freeze([
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  // AWS keys are checked conditionally inside superRefine when STORAGE_PROVIDER=s3.
  'RESEND_API_KEY',
]);

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535),
    NODE_ENV: z.enum(['development', 'test', 'production']),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_IN: z.string().min(1, 'JWT_EXPIRES_IN is required'),
    JWT_REFRESH_SECRET: z
      .string()
      .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    JWT_REFRESH_EXPIRES_IN: z.string().min(1, 'JWT_REFRESH_EXPIRES_IN is required'),
    // Optional. Empty leaves password login working; Google routes return 503.
    GOOGLE_CLIENT_ID: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(1).optional(),
    ),
    CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL'),
    CORS_ORIGIN: z.string().min(1, 'CORS_ORIGIN is required'),
    PLATFORM_FEE_PERCENT: z.coerce.number().min(0).max(100),
    GST_ON_FEE_PERCENT: z.coerce.number().min(0).max(100),
    // Storage provider: 'mongodb' (default, uses GridFS) or 's3' (AWS S3).
    // Defaults to 'mongodb' so the app works without any AWS configuration.
    STORAGE_PROVIDER: z.preprocess(
      (value) => (value === '' || value === undefined ? 'mongodb' : String(value).trim()),
      z.enum(['mongodb', 's3']),
    ),
    // AWS S3 credentials — required only when STORAGE_PROVIDER=s3.
    AWS_ACCESS_KEY_ID: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(1).optional(),
    ),
    AWS_SECRET_ACCESS_KEY: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(1).optional(),
    ),
    AWS_BUCKET: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(1).optional(),
    ),
    AWS_REGION: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(1).optional(),
    ),
    RESEND_API_KEY: z.string().min(1, 'RESEND_API_KEY is required'),
    RESEND_FROM: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().min(3, 'RESEND_FROM must be a sender address').optional(),
    ),
    OTP_EXPIRY_MIN: z.coerce.number().int().positive(),
    BCRYPT_SALT_ROUNDS: z.preprocess(
      (value) => (value === undefined || value === '' ? 12 : value),
      z.coerce.number().int().min(10).max(15),
    ),
    DEV_OTP: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : value),
      z.string().regex(/^\d{6}$/, 'DEV_OTP must be a 6-digit code').optional(),
    ),
    // Admin account seeded at startup (src/services/adminSeed.service.js).
    ADMIN_EMAIL: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().email('ADMIN_EMAIL must be a valid email').optional(),
    ),
    // Used only when the admin account is first created.
    ADMIN_PASSWORD: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value)),
      z.string().optional(),
    ),
    // Admin UI origin used for incident and request links. No path secrets or tokens.
    ADMIN_APP_URL: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().optional(),
    ),
    GEMINI_API_KEY: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : String(value).trim()),
      z.string().optional(),
    ),
    MENTOR_AI_ENABLED: z.preprocess((value) => {
      if (value === '' || value === undefined || value === null) return true;
      if (value === true || value === 'true' || value === '1') return true;
      if (value === false || value === 'false' || value === '0') return false;
      return value;
    }, z.boolean({ errorMap: () => ({ message: 'MENTOR_AI_ENABLED must be true or false' }) })),
    MENTOR_AI_MODEL: z.preprocess(
      (value) => (value === '' || value === undefined ? 'gemini-3.5-flash' : String(value).trim()),
      z.string().min(1),
    ),
    MENTOR_AI_TIMEOUT_MS: z.preprocess(
      (value) => (value === '' || value === undefined ? 12000 : value),
      z.coerce.number().int().min(3000).max(60000),
    ),
    PAYMENTS_ENABLED: z.preprocess((value) => {
      if (value === '' || value === undefined || value === null) return false;
      if (value === true || value === 'true' || value === '1') return true;
      if (value === false || value === 'false' || value === '0') return false;
      return value;
    }, z.boolean({ errorMap: () => ({ message: 'PAYMENTS_ENABLED must be true or false' }) })),
    PAYMENT_GATEWAY: z.preprocess(
      (value) => (value === '' || value === undefined ? 'razorpay' : String(value).trim()),
      z.literal('razorpay', { errorMap: () => ({ message: 'PAYMENT_GATEWAY must be razorpay' }) }),
    ),
    RAZORPAY_MODE: z.preprocess(
      (value) => (value === '' || value === undefined ? 'test' : String(value).trim()),
      z.enum(['test', 'live'], { errorMap: () => ({ message: 'RAZORPAY_MODE must be test or live' }) }),
    ),
    RAZORPAY_KEY_ID: z.preprocess(blankToUndefined, z.string().min(8).optional()),
    RAZORPAY_KEY_SECRET: z.preprocess(blankToUndefined, z.string().min(8).optional()),
    RAZORPAY_WEBHOOK_SECRET: z.preprocess(blankToUndefined, z.string().min(8).optional()),
    RAZORPAY_MAX_ORDER_PAISE: z.preprocess(
      (value) => (value === '' || value === undefined ? 50_000_000 : value),
      z.coerce.number().int().min(100).max(100_000_000_000),
    ),
  })
  .superRefine((data, ctx) => {
    const origins = data.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);
    if (origins.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN must include at least one origin',
      });
    }

    if (data.PAYMENTS_ENABLED) {
      if (data.PAYMENT_GATEWAY !== 'razorpay') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PAYMENT_GATEWAY'],
          message: 'PAYMENT_GATEWAY must be razorpay when payments are enabled',
        });
      }
      if (!data.RAZORPAY_KEY_ID || !data.RAZORPAY_KEY_SECRET || !data.RAZORPAY_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RAZORPAY_KEY_ID'],
          message: 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required when PAYMENTS_ENABLED=true',
        });
      }
      const prefix = data.RAZORPAY_MODE === 'live' ? 'rzp_live_' : 'rzp_test_';
      if (data.RAZORPAY_KEY_ID && !data.RAZORPAY_KEY_ID.startsWith(prefix)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RAZORPAY_KEY_ID'],
          message: `RAZORPAY_KEY_ID must start with ${prefix} when RAZORPAY_MODE=${data.RAZORPAY_MODE}`,
        });
      }
      if (data.RAZORPAY_MODE === 'live' && data.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RAZORPAY_MODE'],
          message: 'Live mode cannot use a test key id',
        });
      }
      for (const key of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) {
        if (data[key] && PLACEHOLDER_PATTERN.test(data[key])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: 'Insecure placeholder value is not allowed for Razorpay',
          });
        }
      }
      if (data.RAZORPAY_MODE === 'live') {
        let clientUrl;
        try {
          clientUrl = new URL(data.CLIENT_URL);
        } catch {
          clientUrl = null;
        }
        if (!clientUrl || clientUrl.protocol !== 'https:' || !isPublicHostname(clientUrl.hostname)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CLIENT_URL'],
            message: 'CLIENT_URL must be a public https origin when RAZORPAY_MODE=live',
          });
        }
      }
    }

    // When using S3, all four AWS variables are required.
    if (data.STORAGE_PROVIDER === 's3') {
      for (const key of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_BUCKET', 'AWS_REGION']) {
        if (!data[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required when STORAGE_PROVIDER=s3`,
          });
        }
      }
    }
    if (data.ADMIN_APP_URL) {
      let adminUrl;
      try {
        adminUrl = new URL(data.ADMIN_APP_URL);
      } catch {
        adminUrl = null;
      }
      const adminPath = adminUrl?.pathname && adminUrl.pathname !== '/' ? adminUrl.pathname : '';
      if (
        !adminUrl ||
        (adminUrl.protocol !== 'http:' && adminUrl.protocol !== 'https:') ||
        adminUrl.username ||
        adminUrl.password ||
        adminUrl.search ||
        adminUrl.hash ||
        adminPath
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_APP_URL'],
          message: 'ADMIN_APP_URL must be an http(s) origin with no credentials, path, query, or hash',
        });
      } else if (data.NODE_ENV === 'production' && adminUrl.protocol !== 'https:') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_APP_URL'],
          message: 'ADMIN_APP_URL must use HTTPS in production',
        });
      }
    }

    if (data.NODE_ENV !== 'production') {
      return;
    }

    if (data.DEV_OTP) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DEV_OTP'],
        message: 'DEV_OTP is not allowed in production',
      });
    }

    if (data.JWT_SECRET === data.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_SECRET',
      });
    }

    if (!data.RESEND_FROM) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RESEND_FROM'],
        message: 'RESEND_FROM is required in production',
      });
    }

    let clientUrl;
    try {
      clientUrl = new URL(data.CLIENT_URL);
    } catch {
      clientUrl = null;
    }

    if (!clientUrl || clientUrl.protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL must use HTTPS in production',
      });
    }

    for (const key of PRODUCTION_SECRET_KEYS) {
      if (data[key] !== undefined && PLACEHOLDER_PATTERN.test(data[key])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: 'Insecure placeholder value is not allowed in production',
        });
      }
    }

    // AWS placeholder check — only relevant when actually using S3 in production.
    if (data.STORAGE_PROVIDER === 's3') {
      for (const key of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) {
        if (data[key] !== undefined && PLACEHOLDER_PATTERN.test(data[key])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: 'Insecure placeholder value is not allowed in production',
          });
        }
      }
    }
  });

const applyEnvAliases = (source) => {
  const data = { ...source };

  if (!data.MONGODB_URI && data.MONGO_URI) {
    data.MONGODB_URI = data.MONGO_URI;
  }

  if (!data.JWT_EXPIRES_IN && data.JWT_EXPIRE) {
    data.JWT_EXPIRES_IN = data.JWT_EXPIRE;
  }

  if (!data.JWT_REFRESH_EXPIRES_IN && data.JWT_REFRESH_EXPIRE) {
    data.JWT_REFRESH_EXPIRES_IN = data.JWT_REFRESH_EXPIRE;
  }

  if (!data.DEV_OTP && data.MVP_OTP) {
    data.DEV_OTP = data.MVP_OTP;
  }

  if (!data.RESEND_FROM && data.MAIL_FROM) {
    data.RESEND_FROM = data.MAIL_FROM;
  }

  if (!data.RESEND_FROM && data.EMAIL_FROM) {
    data.RESEND_FROM = data.EMAIL_FROM;
  }

  if (data.NODE_ENV === 'test') {
    if (!data.RAZORPAY_KEY_ID) data.RAZORPAY_KEY_ID = 'rzp_test_sharework_local';
    if (!data.RAZORPAY_KEY_SECRET) data.RAZORPAY_KEY_SECRET = 'test_razorpay_key_secret_value';
    if (!data.RAZORPAY_WEBHOOK_SECRET) data.RAZORPAY_WEBHOOK_SECRET = 'test_razorpay_webhook_secret';
    if (!data.RAZORPAY_MODE) data.RAZORPAY_MODE = 'test';
  }

  return data;
};

export const validateEnvironment = (source) => envSchema.safeParse(applyEnvAliases(source));

const parsed = validateEnvironment(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    const path = issue.path.join('.') || 'unknown';
    console.error(`  - ${path}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = Object.freeze(parsed.data);

export const corsOrigins = [...new Set([
  env.CLIENT_URL,
  ...env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
])];
