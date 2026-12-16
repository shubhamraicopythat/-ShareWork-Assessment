# ShareWork

Fixed-price marketplace. A customer and a provider agree in chat, the customer funds escrow, the provider delivers, and the escrow releases after customer approval or an admin action.

This repository has three applications. Express is the only live business API. The customer app also contains a frozen Next.js `src/app/api` tree. Live screens do not use it.

| App | Folder | Dev command | URL |
|---|---|---|---|
| Customer and provider UI | `customer-and-provider-frontend-sharework` | `npm run dev` | http://localhost:3000 |
| Admin UI | `admin-frontend-sharework` | `npm run dev` | http://localhost:3001 |
| Backend API | `backend-sharework` | `npm run dev` | http://localhost:5000 |

There is no root `package.json`. Install and run each app in its own folder. The package manager is npm. Each app has its own `package-lock.json`.

## Prerequisites

- Node.js 20 or newer. The backend `package.json` sets `"node": ">=20"`.
- npm.
- MongoDB listening on port 27017, or Docker so the backend compose file can start it.
- Razorpay test key id, key secret, and webhook secret, plus `PAYMENTS_ENABLED=true`, if you want a checkout to succeed. The flag defaults to false. `PAYMENT_GATEWAY` must be `razorpay`. Placeholders are rejected when payments are enabled.

Chat, agreements, and project screens do not call Razorpay until someone funds a project. File upload needs real AWS credentials. Live OTP email needs Resend. Local admin login can use `DEV_OTP` without a mailbox.

## Environment

From `backend-sharework`:

```bash
copy .env.example .env
```
On macOS or Linux, use `cp .env.example .env`. Edit `.env` on your machine. Do not commit it. `.env.example` contains names and placeholders only.

Startup reads `backend-sharework/src/config/env.js` and exits if validation fails. In `NODE_ENV=development` these names are required:


| Name | Local value |
|---|---|
| `PORT` | `5000` |
| `NODE_ENV` | `development` |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/sharework` when Mongo is on the host. The compose service name is `mongodb` only inside that Docker network. |
| `JWT_SECRET` | At least 16 characters. Not the placeholder `replace_me` if you later set `NODE_ENV=production`. |
| `JWT_EXPIRES_IN` | Example in `.env.example`: `7d` |
| `JWT_REFRESH_SECRET` | At least 16 characters, different from `JWT_SECRET` in production |
| `JWT_REFRESH_EXPIRES_IN` | Example in `.env.example`: `30d` |
| `CLIENT_URL` | `http://localhost:3000` |
| `CORS_ORIGIN` | `http://localhost:3000,http://localhost:3001` |
| `PLATFORM_FEE_PERCENT` | `10` in the example. This is the provider fee percent on release, not the customer checkout fee. |
| `GST_ON_FEE_PERCENT` | `18` in the example |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BUCKET`, `AWS_REGION` | Required strings. Placeholders let the process start. Uploads fail until the values are real. |
| `RESEND_API_KEY` | Required string. Placeholders let the process start. |
| `OTP_EXPIRY_MIN` | `10` in the example |
| `PAYMENTS_ENABLED` | `false` by default. `true` requires Razorpay key id, key secret, and webhook secret. |
| `PAYMENT_GATEWAY` | `razorpay`. Any other value fails startup. |
| `RAZORPAY_MODE` | `test` or `live`. Empty becomes `test`. |
| `RAZORPAY_KEY_ID` | Public key id. `rzp_test_` in test mode and `rzp_live_` in live mode. |
| `RAZORPAY_KEY_SECRET` | Server only. Never put this in a frontend env. |
| `RAZORPAY_WEBHOOK_SECRET` | Server only. Test and live secrets are different. |

`RAZORPAY_MAX_ORDER_PAISE` defaults to `50000000`. Checkout uses an in-page Razorpay modal. The webhook path is `/api/payments/razorpay/webhook` on the public API host. `backend-sharework/.env` is local only. The API host's environment screen holds the deployed values. Leave `PAYMENTS_ENABLED=false` until the Razorpay account, webhook, and a staging checkout are confirmed.

`CORS_ORIGIN` in `.env.example` lists only port 3000. The server allows `CLIENT_URL` plus every origin in `CORS_ORIGIN`. Add `http://localhost:3001` or the admin app's browser calls are rejected by CORS.

Optional names:

| Name | Effect when empty |
|---|---|
| `RESEND_FROM` | Mail send fails when a real message is attempted. Not required to boot in development. Required in production. |
| `DEV_OTP` | Leave empty for a random OTP. In development, a 6-digit value is the OTP the server stores. Rejected when `NODE_ENV=production`. |
| `RAZORPAY_MAX_ORDER_PAISE` | Integer paise cap. Empty becomes `50000000`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Startup skips creating an admin. `npm run seed` also skips the admin when `ADMIN_EMAIL` is empty. |
| `ADMIN_APP_URL` | Links in some admin emails have no admin origin. Local value: `http://localhost:3001`. |

`ADMIN_PASSWORD` is stored only when it passes the password policy in `backend-sharework/src/validations/passwordPolicy.js`: 12 or more characters, with uppercase, lowercase, a number, and a symbol. The example value `replace_me` does not pass, so the admin password is not saved until you replace it.

Addresses ending in `@example.com` do not receive OTP mail (`backend-sharework/src/services/mail.service.js`). The example admin address is `admin@example.com`. For local admin login, set `DEV_OTP` to six digits and submit that code to `POST /api/auth/verify-otp`. Use a non-example address and a real Resend sender only when you want a mailbox delivery. Mailbox delivery is not claimed verified here.

Neither frontend has an `.env.example`. Both default `NEXT_PUBLIC_API_BASE_URL` to `http://localhost:5000` (`customer-and-provider-frontend-sharework/src/lib/api.ts` and `admin-frontend-sharework/lib/api.js`). Create `.env.local` in a frontend only when the API is on another origin. Restart `npm run dev` after changing it. A deployed frontend reads that variable from the hosting platform at build time. The API host reads Razorpay secrets from its own environment, not from a frontend file.

## Install and database

Start MongoDB before the API.

Host MongoDB: create or use the database named in `MONGODB_URI`. No schema migration command is required for a new local database. Mongoose creates collections on use.

Docker, from `backend-sharework`:

```bash
docker compose up mongodb
```

That starts the `mongodb` service in `backend-sharework/docker-compose.yml` and publishes port 27017. Leave the compose `backend` service stopped while you use `npm run dev`, or you will have two API processes.

Then, still in `backend-sharework`:

```bash
npm install
npm run seed
npm run dev
```

`npm run seed` refuses `NODE_ENV=production`. It upserts:

| Role | Email | Password |
|---|---|---|
| customer | `customer@sharework.dev` | `ShareWorkDev1!` |
| provider | `provider@sharework.dev` | `ShareWorkDev1!` |

The admin email and password come from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Seed calls `ensureDefaultAdmin({ resetPassword: true })`, so a policy-valid `ADMIN_PASSWORD` replaces the stored admin password. Customer and provider seed logins can receive tokens. Admin login returns `requiresOtp` until `POST /api/auth/verify-otp`.

Check the API:

```bash
curl http://localhost:5000/health
```

`200` and `"db": "connected"` means Mongo is up. `503` and `"db": "disconnected"` means the API process is up and Mongo is not.

Browsable API docs, when the API is running: http://localhost:5000/api-docs and http://localhost:5000/openapi.json.

## Run the apps

Use three terminals. Start Mongo, then the backend, then either UI.

Customer and provider:

```bash
cd customer-and-provider-frontend-sharework
npm install
npm run dev
```

Open http://localhost:3000. The script is `next dev -p 3000`.

Admin:

```bash
cd admin-frontend-sharework
npm install
npm run dev
```

Open http://localhost:3001. The script is `next dev -p 3001`.

`npm run build` in either frontend is a local Next.js compile. It does not deploy and it does not call Razorpay. `npm start` serves that build. Use `npm run dev` for day-to-day work.

## What needs credentials

| Feature | Needs |
|---|---|
| API boot | Valid `.env` as listed above, plus MongoDB |
| Signup, chat, agreements, projects | API and MongoDB. Seed users are enough for a first login. |
| Escrow funding | `PAYMENTS_ENABLED=true`, Razorpay test key id and secret, a customer with a 10-digit Indian mobile number, and an `agreement_pending` project the customer owns. The seed customer phone is `+919900000001`. |
| Webhooks on a laptop | A public https URL that is not localhost or ngrok.io. Register `https://<public-api-host>/api/payments/razorpay/webhook` in the Razorpay dashboard for the selected mode. The repository does not register it. |
| OTP email | `RESEND_API_KEY`, `RESEND_FROM`, and an address that does not end in `@example.com` |
| File upload | Real `AWS_*` values |
| Provider withdrawal | No payout credentials. The API stores a pending transaction. |

`PAYMENTS_ENABLED` defaults to false. Live mode requires an `rzp_live_` key id, a live webhook secret, and a public https `CLIENT_URL`. Browser checkout, webhook delivery, and gateway refunds have not been verified against a live Razorpay account. `npm run test:payments` mocks Razorpay and does not print secrets.

Payment behavior is documented in `backend-sharework/docs/razorpay.md`. Frontend route notes are in `backend-sharework/docs/frontend-integration.md`. Each app also has its own README.

## Local checks

From `backend-sharework`. These scripts use an in-memory MongoDB and do not call Razorpay:

```bash
npm run test:payments
npm run test:agreement-addons
npm run test:first-contact
```

Other `npm run test:*` scripts are listed in `backend-sharework/package.json`. There is no root test command. The frontends have `npm run lint` and no `npm test`.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Process exits immediately with `Invalid environment configuration` | The printed key failed `env.js`. JWT secrets must be at least 16 characters. When payments are enabled, the Razorpay key id, key secret, and webhook secret are required, and the key prefix must match `RAZORPAY_MODE`. |
| `GET /health` returns 503 | MongoDB is not running, or `MONGODB_URI` points at the wrong host. Use `127.0.0.1` for a host database. |
| Browser CORS error from the admin app | `CORS_ORIGIN` does not include `http://localhost:3001`. |
| Frontend calls the wrong API | `NEXT_PUBLIC_API_BASE_URL` was set and the dev server was not restarted. |
| `create-order` returns 400 | The project is not `agreement_pending`, the caller is not the customer, or the user has no 10-digit Indian mobile number. |
| `create-order` returns 502 | Razorpay rejected the call. Escrow was not funded. |
| Admin login never emails a code | The admin address ends in `@example.com`, or Resend is not configured. Use `DEV_OTP` locally. |
| Admin password was not saved | `ADMIN_PASSWORD` failed the 12-character policy. The server logs that warning. |
| Upload fails | AWS values are still placeholders. |
| Port already in use | Another process holds 5000, 3000, or 3001. |

Do not commit `.env`, `.env.local`, or Razorpay secrets. The browser may receive the public `keyId` and `mode` (`test` or `live`). It must not receive the key secret or webhook secret. Hosting dashboards are separate from files in this repo. Set backend variables on the API host and `NEXT_PUBLIC_API_BASE_URL` on each frontend host.

## Hosting launch entries

Leave `PAYMENTS_ENABLED=false` on the first production deploy. Startup logs the Razorpay mode and whether payments are enabled. It does not log credentials.

Set these on the API host when launching. Use placeholders in git. Put real values only in the host's environment screen.

| Name | Production value |
|---|---|
| `PAYMENTS_ENABLED` | `false` until the live checklist passes, then `true` |
| `PAYMENT_GATEWAY` | `razorpay` |
| `RAZORPAY_MODE` | `live` |
| `RAZORPAY_KEY_ID` | Live key id starting with `rzp_live_` |
| `RAZORPAY_KEY_SECRET` | Live key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Live webhook secret, different from the test secret |
| `RAZORPAY_MAX_ORDER_PAISE` | `50000000` unless the live account cap differs |
| `CLIENT_URL` | Public https customer origin |
| `CORS_ORIGIN` | Public https customer and admin origins |
| `ADMIN_APP_URL` | Public https admin origin |

On each frontend host, set `NEXT_PUBLIC_API_BASE_URL` to the public API origin before the build. If it is omitted, the local default is `http://localhost:5000`. A page opened on a public host refuses that local default. Rebuild after changing it.

In the Razorpay dashboard for the selected mode, register `https://<public-api-host>/api/payments/razorpay/webhook`. Subscribe to `payment.captured`, `order.paid`, `refund.processed`, and `refund.failed`. This repository does not call that dashboard.
