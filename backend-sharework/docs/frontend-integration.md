# ShareWork frontend integration mapping

This document maps `Backend_Integration.pdf` suggested endpoints to the **current** backend. Do not invent duplicate APIs for naming differences.

Base URL (local): `http://localhost:5000` when `PORT=5000`.
Frontend origins allowed by CORS: `http://localhost:3000` (Customer/Provider), `http://localhost:3001` (Admin).
Set frontend `NEXT_PUBLIC_API_BASE_URL` to the same origin the backend listens on. If `PORT` is not 5000, both frontends must override the default.

Live OTP email requires `RESEND_API_KEY` and `RESEND_FROM`.

Machine-readable docs: `GET /openapi.json`
Browsable docs: `GET /api-docs`

## Auth

| Contract | Actual | Notes |
|---|---|---|
| `POST /api/auth/login` | `POST /api/auth/login` | Body: `{ email, password, role }`. Verified accounts return `{ success, user, token, refreshToken }`. Unverified accounts return `{ success, user, requiresVerification, message, retryAfterSeconds }` with no tokens. |
| `POST /api/auth/signup` | `POST /api/auth/signup` | Creates an unverified user and emails an OTP. Does **not** issue JWTs. |
| `POST /api/auth/verify-otp` | `POST /api/auth/verify-otp` | Body `{ email, otp }`. On success returns `{ verified, user, token, refreshToken }`. |
| `POST /api/auth/resend-otp` | `POST /api/auth/resend-otp` | Body `{ email, purpose: "verify" \| "reset" }`. Rotates the OTP even if the previous code expired. Cooldown and resend limits apply. |
| `GET /api/auth/me` | `GET /api/users/me` | Current authenticated user + role profile. |
| `POST /api/auth/logout` | none | JWT is stateless. Logout is **client-side token disposal**. There is no server-side revoke/blacklist. `refreshToken` is not persisted. Use `POST /api/auth/refresh` to rotate tokens. |
| `POST /api/auth/forgot-password` | `POST /api/auth/forgot-password` | Body `{ email }`. Always `{ message: "OTP sent" }`. |
| `POST /api/auth/reset-password` | `POST /api/auth/reset-password` | Body `{ email, otp, newPassword }`. Completes recovery. |

Frontend must send `Authorization: Bearer <token>` on protected routes.

Customer routes require `user.role === "customer"`. Provider routes require `user.role === "provider"`.

## Profile

`GET /api/users/me` returns `{ success, user, profile }`.

Customer `user` includes id, name, email, phone, role, isVerified.
Customer `profile` includes company/bio fields and optional `country` (CustomerProfile, not User).

Provider `profile` includes `title` and `location` (free text, shown under the name on the search card) alongside bio, skills, categories and pricing. Both can be sent to `PUT /api/users/me`; approved providers send them through the usual profile change request. `POST /api/auth/signup` accepts optional `title` and `location` for `role: "provider"`.

Banned accounts receive `403` on authenticated calls. That is the account-status signal. `isBanned` is not included on the customer payload.

## Discovery

| Contract | Actual |
|---|---|
| `GET /api/experts` | `GET /api/customers/discover` |

Customer JWT only. Query: `category`, `budgetMin`, `budgetMax`, `rating`, `online`, `search`, `page`.

Response: `{ success, providers, total, page }`.
Provider item: id, name, avatar, title, location, bio, skills, rating, reviewsCount, portfolioProjects, totalEarnings, startingPrice, onlineStatus, isVerified.

## Projects

| Contract | Actual |
|---|---|
| `GET /api/customer/projects` | `GET /api/projects?role=customer` |
| `GET /api/customer/projects/:id` | `GET /api/projects/:id` |

`role` is a filter label. Identity always comes from the JWT. A customer passing `role=provider` gets an empty list, not another user’s projects.

Field mapping:

- `fixedPrice` → frontend `amount`
- `providerId` → frontend `providerName` via `GET /api/users/:id/profile` (name is not denormalized on the project)
- `status`, `progress`, `escrow` are already on the project object

## Conversations

| Contract | Actual |
|---|---|
| `GET /api/customer/conversations` | `GET /api/conversations` |
| `GET /api/customer/conversations/:id/messages` | `GET /api/conversations/:id/messages` |
| `POST /api/customer/conversations/:id/messages` | `POST /api/conversations/:id/messages` |
| mark read | `POST /api/conversations/:id/read` |

These routes are participant-scoped, not customer-only. Providers use the same paths.

Field mapping:

- `unreadCount` is a map keyed by user id. Use `unreadCount[currentUserId] ?? 0`
- chat notifications are derived from the conversation list, not stored per message: one
  bell entry per thread showing `unreadCount[currentUserId]`, and the bell badge is the sum
  across threads. `POST /api/conversations/:id/read` clears the caller's count (idempotent,
  returns `{ conversationId, unreadCount: 0, cleared }`) so an open thread stays read;
  `GET .../messages` keeps clearing it for older clients. Only the caller's count changes.
- message text is `content`
- sender is `senderId`
- timestamp is `createdAt`
- participants on list are public user objects when populated

Socket.IO uses the same JWT (`auth.token` or `Authorization`). Join and send are participant-checked.
File messages are HTTP multipart only. Socket `send_message` is text-only.

## Files

| Contract | Actual |
|---|---|
| Stored file download | `GET /api/files/:id` |
| Deliverable submit | `POST /api/projects/:id/submit-deliverable` multipart `files` + `message` |
| Chat attachment | `POST /api/conversations/:id/messages` multipart `file` + `content` + `type=file` |
| Gig portfolio | `POST /api/gigs` and `PUT /api/gigs/:id` multipart `portfolioImages` |

API JSON never returns raw S3 URLs or storage keys. File refs are `{ id, originalName, mimeType, size, url }` where `url` is `/api/files/:id`.
Portfolio downloads are public. Deliverables and chat attachments require a participant JWT.

## Payments

`GET /api/transactions/me` is the customer payment history.

Sandbox funding:

- `POST /api/payments/create-order` with `{ projectId }` returns `{ success, orderId, razorpayOrderId, keyId, amount, currency, mode }`. `mode` is `test` or `live`. `keyId` is the public Razorpay key id. The amount is server-side `fixedPrice + ₹99` in paise. A missing Indian mobile number returns 400 and no order is created. Payments stay off until `PAYMENTS_ENABLED=true`.
- The browser opens `https://checkout.razorpay.com/v1/checkout.js` with that public key and order id. Closing the modal is not payment.
- `POST /api/payments/verify-checkout` with `{ projectId }` returns `{ success, funded, status, refundStatus, message }`. Optional Razorpay signature fields are checked against the stored order id. Escrow locks only when Razorpay shows a captured payment for that order, in INR, for the stored paise amount. `authorized` does not fund escrow. `status: "reconciliation_required"` means the payment was collected and escrow was not funded. `status: "reconciled"` means the project amount was refunded. Neither status is a completed escrow refund.
- If checkout redirects, `/checkout/return` calls that verify route. Query `order_id` is not trusted.
- Webhook: `POST /api/payments/razorpay/webhook`. Register it in the Razorpay dashboard for the same mode as `RAZORPAY_MODE`. Code does not do that. The browser cannot set the webhook URL.

`POST /api/payments/verify` is not a route. Checkout is Razorpay only. See `docs/razorpay.md`.

Transaction fields: `id`, `projectId`, `amount`, `status`, `createdAt`, `escrowStatus`, fee/gst/net, `paymentGateway`, `gatewayTransactionId`.

Missing on purpose (join in the frontend):

- `projectTitle` ← `GET /api/projects/:id` → `project.title`
- `providerName` ← project `providerId` + public profile
- `date` ← `createdAt`

## Categories

| Contract | Actual |
|---|---|
| public list | `GET /api/categories` |
| admin list | `GET /api/admin/categories` |
| admin create/update/delete | `POST /api/admin/categories`, `PUT /api/admin/categories/:id`, `DELETE /api/admin/categories/:id` |

Gig create and discovery filters use active database category names. System names `UI/UX`, `Web`, `App`, `Figma`, `IT` are seeded and cannot be deleted.

## Landing

| Contract | Actual |
|---|---|
| public landing sections | `GET /api/landing` |

Public. No auth. Returns `{ success, categories, popularServices }`.

- `categories`: publicly listed categories (`isActive: true`, same as `GET /api/categories`) with unique `providers` count (visible providers matching discover rules), `subtitle` (top skills), and existing `gigs` count.
- `popularServices`: up to **15 unique providers**, ranked like discover (`ProviderProfile.rating` desc, `_id` asc). Each item includes that provider’s newest active gig for the card (`createdAt` desc, same as public profile / provider gig list). Providers without an active gig are omitted.

## Notifications

| Contract | Actual |
|---|---|
| inbox | `GET /api/notifications` |
| unread | `GET /api/notifications/unread-count` |
| mark one read | `PATCH /api/notifications/:id/read` |
| mark all read | `PATCH /api/notifications/read-all` |
| cut one (dismissed for good) | `DELETE /api/notifications/:id` |

Authenticated user only. Another user's notifications return `403`. A cut notification sets
`isDismissed`, so it is never listed or counted again — not after signing in again.

Status notices (success/error banners) use the same permanent behaviour through the account:

| Contract | Actual |
|---|---|
| notices the user cut | `GET /api/users/me/notices` → `{ notices: string[] }` |
| cut one notice | `POST /api/users/me/notices` with `{ key }` |

The keys live in `User.dismissedNotices`, so a cut banner stays gone on any device.

## Admin

Admin login: `POST /api/auth/login` with `role: "admin"` returns `{ requiresOtp: true }` and no tokens. `POST /api/auth/verify-otp` completes the session.

Sensitive admin mutations write `AdminAuditLog` rows (ban, dispute resolve/split/refund, force-release, settings, category CRUD).

## Response adapter

Backend success:

```json
{ "success": true, "project": {}, "message": "optional" }
```

Payload fields are siblings of `success`, not wrapped in `data`.

Backend error:

```json
{ "success": false, "message": "Authentication required" }
```

HTTP status carries the code. There is no `error.code` object. Optional `details` appears on validation failures. `stack` appears only in development.

Frontend wanting `{ success, data, message }` / `{ success: false, error: { code, message } }` must adapt in its service layer.

## Seed credentials (local only)

```bash
npm run seed
```

| Role | Email | Password |
|---|---|---|
| customer | `customer@sharework.dev` | `ShareWorkDev1!` |
| provider | `provider@sharework.dev` | `ShareWorkDev1!` |
| admin | `admin@sharework.dev` | `ShareWorkDev1!` |

Seed refuses `NODE_ENV=production`. Repeat runs upsert the same development records.
