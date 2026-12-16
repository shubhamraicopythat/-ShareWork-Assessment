import { performance } from 'node:perf_hooks';

const base = 'http://127.0.0.1:5000';

async function timed(label, fn) {
  const t0 = performance.now();
  try {
    const result = await fn();
    const ms = Math.round(performance.now() - t0);
    console.log(JSON.stringify({ label, ms, ok: true, ...result }));
    return result;
  } catch (error) {
    console.log(
      JSON.stringify({
        label,
        ms: Math.round(performance.now() - t0),
        ok: false,
        error: String(error?.message || error),
      }),
    );
    return null;
  }
}

async function req(path, opts = {}) {
  const res = await fetch(`${base}${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

const stamp = Date.now();
const email = `perf-cust-${stamp}@example.com`;
const phone = `+9199${String(stamp).slice(-8)}`;

await timed('health', async () => {
  const r = await req('/health');
  return { status: r.status };
});

await timed('landing', async () => {
  const r = await req('/api/landing');
  return {
    status: r.status,
    cats: r.body?.categories?.length,
    popular: r.body?.popularServices?.length,
  };
});

await timed('landing_cached_repeat', async () => {
  const r = await req('/api/landing');
  return { status: r.status };
});

await timed('categories', async () => {
  const r = await req('/api/categories');
  return { status: r.status, n: r.body?.categories?.length };
});

await timed('signup_customer', async () => {
  const r = await req('/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Perf Customer',
      email,
      phone,
      password: 'password12',
      role: 'customer',
    },
  });
  return { status: r.status, requiresVerification: r.body?.requiresVerification };
});

await timed('verify_otp', async () => {
  const r = await req('/api/auth/verify-otp', {
    method: 'POST',
    body: { email, otp: '123456' },
  });
  return { status: r.status, hasToken: Boolean(r.body?.token) };
});

await timed('login', async () => {
  const r = await req('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'password12', role: 'customer' },
  });
  return { status: r.status, hasToken: Boolean(r.body?.token) };
});

const login = await req('/api/auth/login', {
  method: 'POST',
  body: { email, password: 'password12', role: 'customer' },
});
const token = login.body?.token;
const refresh = login.body?.refreshToken;

await timed('users_me', async () => {
  const r = await req('/api/users/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: r.status };
});

await timed('discover', async () => {
  const r = await req('/api/customers/discover?page=1', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: r.status, total: r.body?.total, n: r.body?.providers?.length };
});

await timed('refresh', async () => {
  const r = await req('/api/auth/refresh', {
    method: 'POST',
    body: { refreshToken: refresh },
  });
  return { status: r.status, hasToken: Boolean(r.body?.token) };
});
