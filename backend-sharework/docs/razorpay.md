# Razorpay checkout

Customer checkouts use Razorpay when `PAYMENTS_ENABLED=true` and `PAYMENT_GATEWAY=razorpay`. Any other gateway value is rejected at startup. `PAYMENTS_ENABLED` defaults to false.

The browser is not payment proof. Escrow locks only after the server fetches a captured payment for the stored order, in INR, for the stored paise amount.

## Hosts

- Express API: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_MODE`, `PAYMENTS_ENABLED`, `PAYMENT_GATEWAY`, `RAZORPAY_MAX_ORDER_PAISE`.
- Customer frontend: no Razorpay secret. Checkout receives the public key id from `POST /api/payments/create-order`.
- Admin frontend: no Razorpay secret.

`NEXT_PUBLIC_*` values are baked in at build time. Changing the API base URL requires a customer frontend rebuild. Changing Razorpay secrets requires an API restart only.

Render and Vercel do not read `.env.example`. Enter values in the host dashboard.

## Webhooks

Test and live use different webhook secrets. Both use the same path on the API host that matches that mode:

`POST https://<api-host>/api/payments/razorpay/webhook`

Subscribe at least to `payment.captured`, `order.paid`, `refund.processed`, and `refund.failed`. Razorpay will not call localhost or ngrok.io.

## Refunds

A project refund sends the escrow amount in paise and always includes `amount`. It does not refund the ₹99 platform fee. That fee treatment needs legal approval before it is treated as final. Split refunds are rejected.

## Uncertain orders

If order creation times out before an order id is stored, the local row stays `create_uncertain` and a second order is not created. Razorpay does not document a receipt search. An admin must look up the receipt in the Razorpay dashboard and reconcile only after the order id is known. Do not invent a second charge.

## Environment templates

Placeholders only. Put real values in the host secret screen, never in git or chat.

Staging API (`sharework-backend` or a separate staging service, with its own database):

- `PAYMENTS_ENABLED=false` until the staging checklist passes, then `true`
- `PAYMENT_GATEWAY=razorpay`
- `RAZORPAY_MODE=test`
- `RAZORPAY_KEY_ID=rzp_test_...`
- `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are different test secrets
- `RAZORPAY_MAX_ORDER_PAISE=50000000` unless the test account cap differs
- `MONGODB_URI` points at the staging database, not production
- `CLIENT_URL` and `CORS_ORIGIN` are the staging customer and admin origins

Production API (`sharework-backend` on Render, `https://sharework-backend.onrender.com`):

- Leave `PAYMENTS_ENABLED=false` on the first deploy of this build
- Activation step, only after live account, domain verification, capture, partial refunds, refund balance, order cap, legal text, and a passed staging checkout are confirmed: set `PAYMENTS_ENABLED=true` and restart the API
- `PAYMENT_GATEWAY=razorpay`
- `RAZORPAY_MODE=live`
- `RAZORPAY_KEY_ID` must start with `rzp_live_`
- `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are different live secrets
- `CLIENT_URL=https://www.thesharework.com`
- `CORS_ORIGIN` includes `https://www.thesharework.com` and the admin origin
- `MONGODB_URI` is the production database

Customer and admin hosts, set before `npm run build`:

- `NEXT_PUBLIC_API_BASE_URL=https://sharework-backend.onrender.com` for production
- Staging uses the staging API origin instead
- Do not set `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` on either frontend

## Cutover

Leave `PAYMENTS_ENABLED=false` until the production checklist is confirmed. Razorpay is the only payment gateway in this repository.
