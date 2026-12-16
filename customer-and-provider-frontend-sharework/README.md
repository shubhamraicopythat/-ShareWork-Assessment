# ShareWork Customer + Provider

One Next.js 16 (TypeScript) application for both **customers** (hire) and **providers** (work). Port **3000**. Role is chosen at login/signup. The live UI is a client SPA (`ShareWorkSpa`) on the App Router.

This app does **not** own business data. The canonical API is Express at `http://localhost:5000`.

Admin is a **separate** app: `sharework-admin` on port **3001**.


## What this application is

Fixed-price marketplace UI:

- Customers discover providers, chat, approve agreements, fund escrow, review deliverables.
- Providers list gigs, chat, create agreements, submit deliverables, view earnings, request withdrawals.

## Prerequisites

- Node.js 20+
- Canonical backend running (`sharework-backend` on port 5000 unless you override the API base URL)
- MongoDB used by the backend (this frontend does not connect to Mongo for live features)

## Installation

```bash
npm install
```

On Windows PowerShell the folder name contains `&`. Use a literal path from the repo root:

```powershell
Set-Location -LiteralPath 'ShareWork-Customer&Provider'
```

## Environment

There is **no** `.env.example` in this folder.

`src/lib/api.ts` defaults `NEXT_PUBLIC_API_BASE_URL` to `http://localhost:5000`. Create `.env.local` only if Express is not on that origin:

```
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
```

That is the only live frontend env var. `.env.local` is local only. A deployed build reads `NEXT_PUBLIC_API_BASE_URL` from this app's hosting environment. It is the public API origin. Razorpay secrets stay on the API host. Do not point it at `src/app/api`. Do not commit `.env.local`.

## Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Scripts from `package.json`:

```bash
npm run dev      # next dev -p 3000
npm run build    # production build
npm start        # next start (port 3000)
npm run lint     # ESLint
```

There is no `npm test` script. Optional: `node tests/password-reset.run.mjs` against a running Express API.

On Windows, `npm run lint` can fail because `&` in the folder name splits `PATH`. Use a quoted ESLint binary path, or `Set-Location -LiteralPath`.

## Authentication

Express JWT. Signup creates an unverified user and sends an OTP (Resend on the backend; live mailbox is configuration-dependent). After verify, `token` + `refreshToken` are stored and sent as `Authorization: Bearer <token>`.

Verified seed customer/provider logins issue tokens without a second OTP. Password reset is `ForgotPasswordFlow` → `/api/auth/forgot-password` and `/api/auth/reset-password`.

Roles used here: `customer` and `provider`. Admin accounts should use `sharework-admin`.

Logout is client-side token disposal.

Seed accounts (created by backend `npm run seed`):

| Role | Email | Password |
|---|---|---|
| customer | `customer@sharework.dev` | `ShareWorkDev1!` |
| provider | `provider@sharework.dev` | `ShareWorkDev1!` |

Development-only.


## Customer functionality

- Discover providers (`GET /api/customers/discover`), including category from `GET /api/categories`
- Provider profile, gigs, and portfolio images
- Start conversation
- Send messages (optional file attach), approve/reject agreements
- Fund escrow is disabled. The control explains that no payment is taken
- Request revision, approve deliverable, submit review, open dispute
- Payments history (`GET /api/transactions/me`)
- Notification inbox (`GET /api/notifications`)

## Provider functionality

- Dashboard stats, gigs (create/update with optional portfolio images), availability
- Profile
- Reply in chat, create agreements
- Submit deliverables (optional files)
- Earnings (`GET /api/provider/earnings`)
- Withdrawal request (`POST /api/provider/withdraw`) — pending record only, not a bank transfer
- Notification inbox

## Chat / Socket.IO

REST is source of truth for messages. Socket.IO connects to the same API base with JWT in `auth.token`.

Events used by the UI: `join_conversation`, `send_message`, `new_message`, `agreement_created`, `escrow_funded`, `deliverable_submitted`, `payment_released`. Disconnect does not crash the UI.

Chat attachments are implemented (multipart → Express → S3). Live S3 success is configuration-dependent and not claimed verified here. Download uses `GET /api/files/:id`.

## Agreements

Provider creates. Customer approves or rejects. Approval creates the project on the backend.

## Projects

Listed with `GET /api/projects?role=customer|provider`. Detail is participant-only. Delivery, revision, approval, review, and dispute go through Express project routes.

## Payments and escrow

Funding uses Razorpay Standard Checkout when the API has payments enabled. The project page and conversation panel call `POST /api/payments/create-order`, open Razorpay Checkout with the public key id returned by the API, then `POST /api/payments/verify-checkout`. The button label includes the project total plus ₹99. A modal close is not treated as success. `/checkout/return` verifies with the authenticated backend and does not trust the return query as proof of payment. The Razorpay key secret is not in this app. Work starts only after escrow is locked.

Those routes do not lock escrow by themselves. Escrow locks only after the backend fetches a captured Razorpay payment for the stored order, amount, and currency. Closing the modal or opening `/checkout/return` is not proof of payment. If funding already created a locked escrow and stopped before the ledger finished, verification can complete that escrow at its original amount even when the project price later changed. If the order is captured but no such unfinished escrow exists, and the current price or agreement no longer matches the checkout snapshot, escrow stays unfunded and the payment goes to reconciliation. That automatic refund covers the project price only, and the ₹99 fee is not included. Browser checkout and webhook delivery are not claimed verified here.

`NEXT_PUBLIC_API_BASE_URL` is read at build time from the frontend hosting environment. This repo has no `.env` file for it. The local default is `http://localhost:5000`. The GitHub callback redirect uses that same value. A page opened on a public host refuses the local default and asks for a rebuild with the public API origin.


Release of an already locked escrow is unchanged.

## Notifications


App shell loads `/api/notifications` and can mark items read. Same API as Admin, scoped to the signed-in user.

## Frozen Next.js `/api`


`src/app/api/**` is leftover from an older in-app API. Live screens use `src/lib/api.ts` → Express `:5000`. Do not add new live features to the frozen routes.

## Troubleshooting

- API errors / CORS: backend not running, or `NEXT_PUBLIC_API_BASE_URL` wrong
- Socket fails: missing JWT or backend down. Chat REST still works
- PowerShell cannot `cd` this folder: `-LiteralPath`
- File upload fails: backend AWS configuration
- OTP email missing: backend Resend configuration / `NODE_ENV=test` skip
- Stale UI after backend changes: restart `npm run dev`
 
## Limitations

- Razorpay is the only payment gateway. Payments stay off until the API host sets `PAYMENTS_ENABLED=true`. Live checkout and webhook delivery are not claimed verified here. Live Resend and S3 depend on backend configuration and are not claimed verified here.
- Withdrawals do not pay out to a bank.

## Relationship to the backend

Keep Express as the only business API. Do not recreate auth, payments, or projects inside Next.js.
