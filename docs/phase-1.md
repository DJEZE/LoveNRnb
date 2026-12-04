# Phase 1 ticket checkout

Ticket checkout refuses a live Stripe key (`sk_live_` or `rk_live_`) unless `TICKETS_ALLOW_LIVE_STRIPE` is exactly `yes`. Any other value keeps that refusal, so merging the switch does not turn on live ticket payments. When the switch is `yes` and the key is live, checkout creation also requires `STRIPE_TICKETS_WEBHOOK_SECRET` to be set and start with `whsec_`. `POST /api/webhooks/stripe-tickets` returns 400 when an event's livemode does not match the key, and it does not issue tickets for that event. The shirt shop and `/api/webhooks/stripe` are unchanged. This document is the operator note for the preview. It does not change production, and live payments stay off until `TICKETS_ALLOW_LIVE_STRIPE=yes` is set in the host environment.

## Database

`DATABASE_URL` is the Neon pooled connection (the host contains `-pooler`). Prisma uses it at runtime. `DIRECT_URL` is the direct Neon connection, without the pooler, and is what migrations use. On a laptop both can be the same local Postgres URL.

```bash
npx prisma migrate deploy
SEED_SAMPLE_EVENT=yes npx tsx prisma/seed.ts
```

The seed refuses to run unless `SEED_SAMPLE_EVENT=yes`. Run it against the preview database. It upserts one fake event, `SAMPLE EVENT - not real`, at `/buy/sample-example-hall`. That page is not linked from the homepage or the nav. `/tickets` is still the Posh embed.

Venue and Event ids are cuid strings. The event image is `hero_image_url`, a plain URL. Phase 5 can add Post, Media, and Comment that reference those ids, and a future Artist id is the same string type. This phase does not pick a storage vendor and does not store file bytes.

## Neon backups

Neon Free, as of the plan page updated November 29, 2026, includes point-in-time restore (Neon calls it instant restore) for 6 hours, capped at 1 GB of change history per project, at no charge. You cannot extend that window on Free. History is kept as Postgres WAL. Restoring rewinds a root branch to a timestamp inside the window; it is not a downloaded backup file. Launch raises the window to as much as 7 days and bills history at $0.20/GB-month. Six hours will not save a mistake noticed the next morning. Do not treat the Free window as a production backup.

## Rate limit

Checkout creation (`POST /api/tickets/checkout`) is limited in Postgres, table `rate_limit_buckets`: 10 requests per 10 minutes per client IP. No new vendor. A fixed window increments one row with `INSERT ... ON CONFLICT`. The shirt shop, mailing list, and inquiry routes are not on this limiter, because they have to keep working when the ticket database is absent. Vercel Firewall is the right edge control for those older routes. This change does not edit the Vercel project. A preview rule, if you add one yourself, would be a rate limit on `POST /api/tickets/checkout`. Do not attach it to the live shirt webhook.

## Holds

A hold lasts 30 minutes plus 30 seconds, and the Checkout session expires at that same instant. Stripe will not accept an expiry under 30 minutes, and the extra 30 seconds covers a clock that is slightly fast. Seats are released only after `checkout.session.expired` and a 5-minute grace period. The clock alone does not release a hold. The next checkout or payment applies that release while it holds the row lock. If Stripe never created a session, the hold is released immediately, because no expiry event will ever arrive. If a payment lands after the seats are gone, we refund it in Stripe, record the refund, and send an apology email.

## Email retry

Ticket and apology emails are rows in `ticket_emails`. A failed send stays pending and is retried after 1 minute, 5 minutes, 15 minutes, 1 hour, and 6 hours. Then it is marked failed.

```bash
npx tsx scripts/retry-ticket-emails.ts
npx tsx scripts/resend-ticket-email.ts SAMPLE-10001
```

Webhook failures increment `ops_counters` key `stripe_tickets_webhook_failures` and write one JSON error log with the count. Email failures use `ticket_email_failures`.

## QR codes

Each ticket is signed with Ed25519. `TICKET_SIGNING_PRIVATE_KEY` stays on the server. `TICKET_SIGNING_PUBLIC_KEYS` is a JSON map of key id to public key. The token carries `kid`. Add the next public key before you retire the old one. Scanners, when they exist, only need the public map.

Apple Wallet is not in this preview. Google Wallet is a demo save link when the issuer variables are set, and the words "Google Wallet pass coming soon" when they are not.
