# Customer accounts audit

Clerk is the customer login. This audit checks that login against Neon, Stripe, Brevo, guest checkout, and the account pages. It does not change prices, fees, or ticket creation.

Status words:

- **present** means the behavior exists and matches the rule.
- **partial** means some of the behavior exists, and the gap is named.
- **missing** means the behavior is not in the repo.

## Summary

| # | Check | Status |
| --- | --- | --- |
| 1 | Clerk user synced to Neon on a unique Clerk user id | missing |
| 2 | Clerk `user.created`, `user.updated`, `user.deleted` webhooks with Svix verification | missing |
| 3 | Profile linked to Stripe customer, orders, tickets, QR codes, check-ins, and saved events | partial |
| 4 | Checkout prefill, plus saved payment methods with explicit consent | partial |
| 5 | Brevo contact sync that includes marketing opt-in only when the user opted in | partial |
| 6 | Guest checkout, and claim of past guest orders only after verified ownership | partial |
| 7 | Lifetime value, loyalty tier, referral code, and recommendation signals as data | partial |
| 8 | Customer APIs and pages scoped to the signed-in user, with isolation tests | partial |

## 1. Clerk to Neon sync

**missing.**

`Customer` is keyed by unique email. It has `passwordHash`, `googleId`, `stripeCustomerId`, and marketing flags. It has no `clerkUserId`. See `prisma/schema.prisma` model `Customer` (around the `stripeCustomerId` and `marketingEmail` fields).

The table and its session, verify, and password-reset tables were added in `prisma/migrations/20261206000000_customer_accounts/migration.sql`. No route writes `Customer`. Password and Google columns are unused. Admin login uses `AdminUser`, not `Customer`.

`Order.clerkUserId` is a nullable column with an index, not a unique key. See `prisma/schema.prisma` field `Order.clerkUserId` and `prisma/migrations/20261206010000_clerk_user_id/migration.sql`, which runs `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "clerk_user_id" TEXT` and adds `orders_clerk_user_id_idx`.

Nothing assigns `clerkUserId`. A search of `*.ts` and `*.tsx` finds reads in `app/api/customer/orders/route.ts`, `app/api/customer/tickets/route.ts`, and `app/account/tickets/page.tsx` only. Two orders can store the same Clerk id. There is no upsert, so nothing prevents a duplicate Neon row per Clerk user, because no row is created.

Profile fields that do exist live in Clerk `privateMetadata` (`gender`, `birthday`, `instagram`, `tiktok`) in `app/api/auth/customer/me/route.ts`. That route does not write Neon.

## 2. Clerk webhooks

**missing.**

Webhook routes are `app/api/webhooks/stripe/route.ts` and `app/api/webhooks/stripe-tickets/route.ts`. There is no Clerk route and no Svix check. `package.json` does not depend on `svix`.

`WebhookEvent` (`prisma/schema.prisma`, model `WebhookEvent`) stores Stripe deliveries. `lib/tickets/webhook.ts` inserts `provider = 'stripe'` and treats a repeated `event_id` with `processed_at` set as already done. That table can hold Clerk deliveries later. It does not today.

## 3. Profile links

**partial.**

| Link | What exists | Gap |
| --- | --- | --- |
| Stripe customer | `Customer.stripeCustomerId` is unique and nullable | No code reads or writes it |
| Orders | `GET /api/customer/orders` and `Order.customerId` | `customerId` is never set. The list matches `clerkUserId` or the raw email |
| Tickets and QR | `app/account/tickets/page.tsx`, `components/account/TicketCard.tsx`, `GET /api/customer/tickets` | QR is signed with `signTicketToken` when keys exist. The same email match is used |
| Check-ins | `Ticket.checkedInAt`, `Ticket.checkedInBy`, `Ticket.status` | The account card and the tickets API do not return check-in |
| Saved events | `components/event/EventActions.tsx` key `lovenrnb.savedEvents` | Browser `localStorage` only. No table and no account list |

Account UI that does exist: `app/account/page.tsx`, `app/account/profile/page.tsx`, `app/account/tickets/page.tsx`, `components/account/ProfileForm.tsx`, `components/account/AccountSidebar.tsx`. Sign-in is `app/sign-in/[[...sign-in]]/page.tsx` via `ClerkProvider` in `components/AppClerkProvider.tsx`.

## 4. Checkout prefill and saved cards

**partial.**

Prefill on the live sheet is present. `components/event/TicketSheet.tsx` loads `GET /api/auth/customer/me` when the sheet opens and fills empty first name, last name, email, phone, and gender. `app/api/auth/customer/me/route.ts` reads Clerk `firstName`, `lastName`, `emailAddresses[0]`, and `phoneNumbers[0]`. It does not check that the email is the verified primary address. `components/tickets/BuyForm.tsx` has the same fields and no prefill. Nothing imports `BuyForm`.

Saved payment methods are missing. `lib/tickets/payments.ts` `createPaymentIntent` sets amount, currency, `automatic_payment_methods`, `receipt_email`, description, and metadata. It does not set `customer`, `setup_future_usage`, or a Customer Session. No consent checkbox exists. `components/event/EmbeddedCheckout.tsx` confirms the PaymentIntent and does not ask to save the card.

`/api/tickets/quote` prices through `buyerFeeQuote` in `lib/tickets/buyer-fee.ts`. For a $20 GA (2000 cents, one fee unit) that function returns `totalCents` 2349 with the current constants (`STRIPE_PERCENT` 0.029, `STRIPE_FIXED_DOLLARS` 0.30, `PLATFORM_DOLLARS_PER_TICKET` 2.50). Do not change those constants. `tests/tickets/buyer-fee.test.ts` still expects `PLATFORM_DOLLARS_PER_TICKET === 2` and a $23 ticket total of 2606. Those assertions do not match the code. Leave them.

## 5. Brevo

**partial.**

`app/api/subscribe/route.ts` creates or updates a Brevo contact (`POST https://api.brevo.com/v3/contacts`) with `FIRSTNAME`, `SMS`, `listIds`, and `updateEnabled: true`. If `BREVO_API_KEY` or `BREVO_LIST_ID` is missing it returns HTTP 500. It does not read a marketing opt-in. Any caller who posts an email is added to the list.

`Customer.marketingEmail` and `Customer.marketingSms` default to `true` and are never written. There is no opt-out update.

Ticket mail (`lib/tickets/email.ts` `brevoSender`) and the inquiry form (`app/api/inquiry/route.ts`) send messages. They are not a contact sync. A missing tickets key throws inside `brevoSender` via `requireEnv`. Checkout itself does not call that function. The Stripe ticket webhook does, when it sends the ticket email.

## 6. Guest checkout and claim

**partial.**

Guest checkout is present. `app/api/tickets/checkout/route.ts`, `app/api/tickets/checkout-multi/route.ts`, and `app/api/tickets/payment-intent/route.ts` do not call Clerk. `middleware.ts` runs Clerk for `/account`, `/sign-in`, `/sign-up`, `/api/auth/customer`, `/api/customer`, `/buy/success`, a Clerk handshake, or a Clerk cookie. A guest with no cookie skips Clerk.

There is no claim flow. No code searches for `claim`. Signed-in reads attach every paid order with the same email string, including an unverified Clerk address. `app/api/customer/orders/route.ts` loads orders where `clerkUserId` equals the session or `email` equals `emailAddresses[0]` and `status` is `paid`.

`app/api/customer/tickets/route.ts` and `app/account/tickets/page.tsx` use the same `OR` without a `paid` status check. That is not a verified primary-email match and it is not a one-time code.

Order creation stays in `lib/tickets/fulfill.ts`, started from the Stripe webhook. It does not set `clerkUserId` or `customerId`. Replays stay idempotent through the unique Stripe ids and `WebhookEvent`.

## 7. Lifetime value, loyalty, referral, recommendations

**partial.**

`lib/tickets/customers.ts` `aggregateCustomers` groups admin CSV rows by email and sums `totalSpendCents` and `orderCount`. That is an export for staff, not a Clerk account. `Order` stores `utmSource`, `utmMedium`, and `utmCampaign`.

There is no loyalty tier, no referral code, and no saved-event or check-in signal tied to a Clerk user. No SQL view computes them.

## 8. Authorization

**partial.**

These require a Clerk session and then over-share by email:

- `GET /api/customer/orders`
- `GET /api/customer/tickets` (also returns a signed QR token)
- `app/account/tickets/page.tsx`

`GET` and `PATCH /api/auth/customer/me` use only `auth().userId` and update that user's Clerk metadata. That part is scoped.

`app/account/layout.tsx` redirects to `/sign-in` when `auth()` has no `userId`.

`tests/tickets/customers.test.ts` covers the admin aggregate and buyer fields on the Stripe webhook. No test shows that user A cannot read user B's orders, tickets, or profile.

`/buy/success` loads an order by `session_id` or `payment_intent` and does not check `userId` (`app/buy/success/page.tsx`). Anyone with the Stripe id in the return URL can open that confirmation. That is the existing guest receipt page. This audit does not treat it as the account API.

## What stays

- Clerk stays the only customer login. Do not wire `Customer.passwordHash`, `CustomerSession`, or `PasswordResetToken`.
- Guest checkout, QR, ticket email, scanning, and admin auth stay.
- Fee math stays. A $20 GA quote stays `totalCents` 2349.
- Schema changes have to be additive. Production build does not run Prisma migrations (`package.json` script `build` runs `prisma generate` and `next build` only).
