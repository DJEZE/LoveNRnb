# Phase 0 plan: LoveNRnB direct ticketing

**Date:** December 1, 2026
**Status:** Plan only. This change adds this document and no application code.
**Reader:** Ugwueze Eze, founder. Technical words are explained the first time they appear.

LoveNRnB sells tickets today through Posh, inside an embedded frame on the website. The goal is a LoveNRnB-owned place to sell tickets, check fans in, and later let fans follow artists and see recaps. Stripe charges the card. Vercel hosts the site. The company keeps the customer relationship instead of renting it from a ticketing middleman.

This document is the build plan. It is not a promise that a given show will sell on the new system. No real artist, venue, or date is used as an example. Every sample on a preview site is labeled fake.

---

## 1. Recommendation

**Salvage the sketch. Start the build from the live website. Do not keep building on `claude/lovenrnb-event-app`.**

There is no branch named `main`. GitHub's default branch is `claude/lovennrb-website-setup-2bbE3`. That branch is the website on Vercel. This plan is cut from that branch. The draft pull request targets that branch.

### What the app branch actually is

`claude/lovenrnb-event-app` was branched from an older copy of the website. The live site has moved 102 commits past that point. Those commits include the shirt shop, the events pages, and the current copy.

On top of that old copy, the app branch adds three things that are written as real screens:

- A vendor application form and an admin review desk for booth applications.
- A staff login that uses an email and a password.
- Phone push notifications through Firebase (Google's service for popping a notification onto an iPhone or Android app).

Fans still cannot buy a ticket on that branch. The database file includes ticket tables, and the comment above them says ticketing is future work and switched off. Nothing in the application creates a ticket, sends a QR code, or scans one. A QR code is the square barcode on a ticket. There are no automated tests. There is no database migration history in the repo, so this plan does not claim the vendor portal has ever run against a real database.

The old ticket checkout on that branch sends the buyer to Stripe with a price code and a quantity of one. It does not set tickets aside, it does not write an order, and the Stripe webhook only writes a log line. A webhook is Stripe calling our server to say "this payment finished." If we issued tickets from the thank-you page instead of from that call, a buyer who paid and then lost signal would never get a ticket.

### What is worth keeping from the sketch

The database sketch has the right instincts. Prices are stored in cents. Door staff is its own role. Each ticket has a secret that is not a guessable number. Check-in is a log of attempts, not a single on/off switch. Each Stripe message is stored by its id so a repeat message cannot mint a second ticket. Sensitive actions can be written to an audit log (a permanent note of who changed what).

Those ideas are reused in the data model below. The tables themselves should be rewritten, not migrated. The sketch has no venue record, no hold that expires, no order line items, no fee or tax amounts on a ticket order, no ticket refunds, no card disputes, no signed QR payload, and no wallet pass. It also has no artists, follows, waitlists, or posts. It designs a second merchandise store beside the shirt shop that is already live. Merging the branch would throw away 102 commits of the public site to gain a vendor desk and a push system for a phone app that does not exist.

Staff login on that branch is a password. A fan should be able to buy with no account. When accounts arrive, the login should be a one-time link in email, not a password to remember.

The vendor portal is a different product. Leave it on the app branch. If festival booths need that desk later, salvage it then, onto the current site, after ticketing is selling.

### The other branches

| Branch | What it is | Use it? |
|---|---|---|
| `claude/lovennrb-website-setup-2bbE3` | The live website. Next.js, the Posh embed on `/tickets`, the Stripe shirt shop, Brevo for the mailing list. This is the GitHub default branch. | **Yes. This is the base.** |
| `claude/lovenrnb-event-app` | Vendor portal, password login, phone push, and an unused ticket sketch. 102 commits behind the live site. | Reference only. Do not merge. |
| `vercel/install-and-configure-vercel-w-bdb8ws` | An older side branch. Its own work adds Vercel Web Analytics and extra waitlist fields. The live site has since moved on and loads Google Analytics. | Do not merge. Revisit analytics later if the founder wants one tool instead of another. |

### Stack we found, and what we keep

The live site is Next.js 14.2.5 (the React framework that serves the pages), React 18, TypeScript, and Tailwind (the styling system). It deploys on Vercel. Stripe is already a dependency, used by the shirt shop. Brevo (the email tool, formerly Sendinblue) is already called for list signup and inquiry mail. Ticket sales on the public tickets page are a Posh embed, not our checkout. The shop's Stripe webhook checks Stripe's signature and then only logs the paid session. It does not fulfill an order in a database, because there is no database.

Keep that stack. Add a Postgres database (Neon, through the Vercel Marketplace) and Prisma (the library that creates the tables from the model in this document). Do not add a new auth vendor, a new email vendor, Firebase, or a native app in order to sell the first ticket.

---

## 2. Who uses it

Three jobs. A person can hold more than one role. Buying a ticket does not require an account.

### Fan

1. **Discover.** Opens a published event page. Sees the venue, the time, the age rule, and the price of each tier. Unpublished events, and any artist marked not announced, are invisible.
2. **Buy.** Picks a tier and a quantity. The price on the button is the price they will pay, unless the founder later chooses a fee line that is also shown before they leave our page. They pay on a Stripe-hosted page. Card numbers never reach our server.
3. **Get the ticket.** Stripe tells our server the payment succeeded. We create the order and one ticket per admission, then email a QR code, a human order number, and links to add the pass to Apple Wallet and Google Wallet.
4. **Transfer.** From a link in the ticket email (phase 3, before accounts exist) and later from "my tickets" (phase 4). The old code stops scanning. The new holder gets a new email and a new pass.
5. **Refund request.** Submits a reason. It does not refund itself. A staff member approves or declines. An approved refund goes back to the same card through Stripe, and that ticket stops scanning.

### Promoter and admin

This is company staff, not an outside promoter account.

1. **Create an event** in draft. It cannot be published while the artist, venue, or date is still a placeholder, and it cannot be published until the founder marks it confirmed.
2. **Set tiers.** Name, price, inventory cap, sale window, per-order limit, and how many people one purchase admits. A group bundle is one purchase that admits several people. The cap counts people.
3. **Promo codes.** A code takes a percent or a fixed amount off, up to a max number of uses. A code can also be the key that reveals a hidden tier. Hidden tiers are the presale tool (phase 4). Plain discounts are phase 3.
4. **Comps.** Issue a real scannable ticket at no charge. Comps consume inventory, or the room oversells. Every comp writes the staff member and the reason into the audit log.
5. **Sales.** Orders, tickets issued, holds still open, comps, refunds, and dollars, per event and per tier.
6. **Payouts report.** What Stripe collected, what Stripe kept as its fee, what was refunded or disputed, and what has reached the bank versus what is still pending. The report reads Stripe. It does not move money.
7. **Refunds.** Approve a fan request, or start a refund. Partial refunds are allowed. The matching tickets are voided.

### Door staff

1. **Scan.** A phone opens the scanner, which is a website that can be installed on the home screen (a PWA: a website that behaves like an app, including when the signal drops). The camera reads the QR. The first valid scan admits. The second scan of the same ticket is rejected, with the time of the first scan.
2. **Offline.** Before doors, the phone downloads a signed list of valid tickets. Scanning works with no signal. When the signal returns, the phone uploads what it scanned.
3. **Backup.** If a fan's phone is dead, staff can look up the order number or the name. That lookup is in the downloaded list, so it also works offline.
4. **Override.** A lead can admit a ticket the scanner rejected. The override requires a reason and is audited. Ordinary door staff do not have refunds, comps, or the full buyer export.

---

## 3. Data model

Names first. Money is integer cents, so $15.00 is stored as `1500`. That avoids rounding. Times are stored in UTC (the world clock) and shown in the venue's time zone.

**Phase 1 creates:** Venue, Event, TicketType, InventoryHold, Order, OrderItem, Ticket, WebhookEvent.
**Phase 2 adds:** CheckIn, ScannerDevice.
**Phase 3 adds:** PromoCode, RefundRequest, Refund, Dispute, AuditLog, TicketTransfer. PromoCode's "unlock a hidden tier" behavior waits for phase 4.
**Phase 4 adds:** User, UserRole, MarketingConsent, Artist, EventArtist, Follow, WaitlistEntry. Orders from phase 1 already store a buyer email, and they attach to a User later if the fan creates an account with that email.
**Phase 5 adds:** Post, Media, Comment.

### How the records connect

- A **Venue** has many **Events**.
- An **Event** has many **TicketTypes**, **Orders**, **WaitlistEntries**, and **Posts**. Announced **Artists** attach through **EventArtist**.
- A **TicketType** has many **InventoryHolds**, **OrderItems**, and **Tickets**.
- An **Order** has many **OrderItems** and **Tickets**, may use one **PromoCode**, and may have **RefundRequests**, **Refunds**, and one **Dispute**.
- An **OrderItem** is one line (a tier, or a shirt add-on). Ticket lines produce one **Ticket** per person admitted. Add-ons produce none.
- A **Ticket** has many **CheckIns** and **TicketTransfers**.
- A **User** has **UserRoles**, **Follows**, **Orders**, and the **CheckIns** they performed as staff.
- **AuditLog** can point at any of the above.
- **WebhookEvent** is not a fan-facing record. It is how we ignore a repeated Stripe message.

### Venue

| Field | What it is |
|---|---|
| id | Internal id |
| name | Public name |
| address, city, state, postal_code | Public address |
| timezone | Used to show doors and show time |
| internal_notes | Never shown on the public page |

### Event

| Field | What it is |
|---|---|
| id, slug | slug is the URL piece, such as `sample-example-hall` |
| name | Public title |
| status | `draft`, `published`, `registration_only`, `cancelled`, `postponed` |
| sales_mode | `onsale`, `registration_only`, `off`. Registration-only is for an official showcase where LoveNRnB is not allowed to sell tickets. It collects a waitlist and sends no QR. |
| venue_id | Required before publish |
| starts_at, ends_at, doors_at | Real times |
| age_policy | Required text before publish, because the age rule is not the same at every show. Example shape: "18+ event, 21+ in the VIP area." |
| description, hero_image_url | Public copy and art |
| confirmation | `unconfirmed` or `founder_confirmed`. Publish is blocked while unconfirmed. |
| fee_mode | `all_in` or `added_at_checkout`. See payments. Sample events use `all_in`. |
| created_at, updated_at, published_at | Bookkeeping |

### TicketType (a tier)

| Field | What it is |
|---|---|
| id, event_id | |
| name | What the fan sees. Sample names only until a real show is confirmed: "Sample GA", "Sample VIP". |
| kind | `ga`, `ga_plus`, `vip`, `early_bird`, `door`, `comp`, `staff`, `group_bundle`, `add_on` |
| price_cents | Face amount. Comps and staff are 0. |
| currency | `usd` |
| inventory_cap | Maximum admissions, not maximum orders |
| admits | How many people one unit lets in. 1 for a normal ticket. 4 for a four-person bundle. An add-on is 0. |
| sold_count | Admissions actually issued. Updated only inside the same lock as the hold. |
| sale_starts_at, sale_ends_at | The sale window. A presale tier simply has an earlier start, and stays hidden until phase 4 unlocks it. |
| min_per_order, max_per_order | Stops a single checkout from taking the whole tier |
| presale_only | Hidden on the public page until a code or an allowed account unlocks it (phase 4) |
| is_active | Staff can turn a tier off without deleting it |
| sort_order | Display order |

Remaining admissions = `inventory_cap - sold_count - admissions sitting in unexpired holds`. A bundle that admits 4 subtracts 4.

### InventoryHold

This is how we avoid selling the same seat twice.

| Field | What it is |
|---|---|
| id, ticket_type_id | |
| admissions | People set aside, not orders |
| status | `active`, `converted`, `released`, `expired` |
| expires_at | Matches the Stripe Checkout session. Stripe's shortest session is 30 minutes, so the hold is 30 minutes. |
| stripe_checkout_session_id | Filled once Stripe accepts the session. Unique. |
| created_at | |

Buying locks that tier's row for the instant we count remaining tickets, then inserts the hold. Two buyers cannot both take the last admission. If the fan pays, the hold converts and tickets are issued. If they quit, the card fails, or 30 minutes pass, the hold releases and the admissions go back on sale.

### Order

| Field | What it is |
|---|---|
| id | |
| public_number | Human code on the email, such as `SAMPLE-10001`. Not a secret. |
| event_id | |
| buyer_user_id | Empty until accounts exist, or until a later account matches the email |
| email, name, phone | Phone is optional |
| status | `pending`, `paid`, `failed`, `refunded`, `partially_refunded`, `disputed`, `cancelled` |
| face_cents | Sum of tier face amounts |
| buyer_fee_cents | 0 when the price is all-in. Otherwise the fee line the fan was shown. |
| discount_cents | Promo code |
| tax_cents | 0 until an accountant says to collect tax |
| total_cents | What Stripe charged. Must equal face + buyer fee − discount + tax. |
| stripe_fee_cents | Filled when Stripe reports its fee, which can be a moment after payment |
| stripe_checkout_session_id | Unique. The idempotency key for "create this order once." Idempotency means doing the same thing twice still produces one result. |
| stripe_payment_intent_id | Unique when present. Stripe's id for the charge. |
| promo_code_id | Optional |
| paid_at, created_at | |

### OrderItem

| Field | What it is |
|---|---|
| id, order_id, ticket_type_id | |
| quantity | Units purchased |
| admits | Copied from the tier at purchase time, so a later edit does not rewrite history |
| unit_price_cents | Face at purchase time |
| line_total_cents | |

A shirt add-on, if the founder wants one, is a line with `admits = 0`. It does not create a QR. Pickup is at the event. The existing shirt shop stays as it is either way.

### Ticket

| Field | What it is |
|---|---|
| id | |
| event_id, order_id, order_item_id, ticket_type_id | |
| owner_email, owner_name, owner_user_id | The current holder. Changes on transfer. |
| status | `issued`, `transferred`, `void`, `refunded`, `checked_in` |
| token_version | Starts at 1. A transfer or a reissue increments it, which kills the old QR. |
| apple_pass_serial, google_pass_id | Empty until the pass is created |
| issued_at, voided_at | |

The QR is not a random picture we store. It is a signed token (a short packet stamped so it cannot be forged). The packet contains the ticket id, the event id, and `token_version`. The stamp is an HMAC, which is a tamper-proof seal made with a secret key. The key lives in Vercel environment variables, not in the database and not in the browser. The scanner checks the seal, then checks that this version is still the live one.

A signed QR stops someone from inventing a ticket. It does not stop a screenshot from being shared. Single use is enforced at the door: the first successful scan wins.

### CheckIn

| Field | What it is |
|---|---|
| id, ticket_id, event_id | |
| staff_user_id, scanner_device_id, gate_name | Who, which phone, which door |
| result | `admitted`, `duplicate`, `invalid`, `void`, `offline_pending` |
| scanned_at | The phone's clock |
| received_at | When our server got it. Empty while the phone is still offline. |
| offline_batch_id | Groups a later upload |
| is_override, override_reason | Lead-only |

### ScannerDevice

| Field | What it is |
|---|---|
| id, name, event_id | |
| last_manifest_version | Which downloaded list this phone is holding |
| last_seen_at | |

### PromoCode

| Field | What it is |
|---|---|
| id, event_id, code | Codes are per event, so the same word can be reused later |
| discount_type | `percent` or `fixed_cents` |
| discount_value | |
| max_redemptions, redeemed_count | |
| starts_at, ends_at, is_active | |
| unlocks_ticket_type_id | Optional. Phase 4. Reveals one hidden tier. It does not have to also discount. |

### RefundRequest, Refund, Dispute

**RefundRequest:** id, order_id, email, reason, status (`pending`, `approved`, `denied`), decided_by, created_at.

**Refund:** id, order_id, stripe_refund_id (unique), amount_cents, ticket_ids voided, reason, created_by, created_at.

**Dispute:** id, order_id, stripe_dispute_id (unique), amount_cents, reason, status, evidence_due_at, outcome. Opening a dispute voids the tickets on that charge until the dispute is won. Won disputes restore tickets that were not already checked in. That rule is a default the founder can change before the first real sale.

### User, UserRole, MarketingConsent

**User:** id, email (unique), name, phone, email_verified_at, created_at. No password column.

**UserRole:** user_id, role. Roles: `fan`, `door`, `door_lead`, `box_office`, `finance`, `super_admin`. A fan row is created only when someone asks for an account or a staff member invites them.

**MarketingConsent:** email or user_id, channel (`email` or `sms`), consented_at, source, revoked_at. Buying a ticket is not marketing consent. The checkbox defaults to off. Ticket delivery email is transactional (the receipt and the QR) and is separate from the newsletter.

### Artist, EventArtist, Follow, WaitlistEntry

**Artist:** id, name, slug, role (`headliner`, `featured`, `dj`, `mc`, `rising`, `other`), bio, image_url, instagram_url, spotify_url, is_public. `is_public` defaults to false. A false artist is invisible on every page, feed, and email.

**EventArtist:** event_id, artist_id, billing_order, is_announced. Both flags must be true before a name renders.

**Follow:** user_id, target_type (`artist` or `event`), target_id, created_at. One follow per pair.

**WaitlistEntry:** id, event_id (optional, for "tell me about a city" before a date exists), email, name, phone (optional), source, consented_at, created_at. One row per email per event. A registration-only event uses this table and never creates an Order.

### Post, Media, Comment (phase 5)

**Post:** id, author_user_id, event_id (optional), body, status (`published`, `hidden`), created_at.
**Media:** id, post_id, kind (`photo` or `clip`), url, width, height, duration_seconds.
**Comment:** id, post_id, user_id, body, status (`published`, `hidden`), created_at.

Nothing in phase 5 posts an artist image, a song, or a clip unless the rights for that file are already cleared. The sample feed uses staff-uploaded sample photos only.

### WebhookEvent and AuditLog

**WebhookEvent:** id, provider (`stripe`), event_id (unique, Stripe's id), event_type, processed_at, error. Processing a Stripe event inserts this row first. If the id already exists, we stop.

**AuditLog:** id, actor_id, action, entity_type, entity_id, before, after, ip, created_at. Required for publish, price changes, cap changes, comps, refunds, transfer overrides, check-in overrides, and role changes.

---

## 4. Architecture

One Next.js app, the one already on Vercel. New ticket pages live next to the current site. The Posh embed stays on `/tickets` until the founder flips a specific confirmed event. Preview deployments (a private URL Vercel makes for each branch) are how the founder clicks each phase. The public domain is not pointed at this work in any phase of this plan.

```
Fan browser
  → our page (event, tier, quantity, all-in price)
  → our server locks the tier, writes a 30-minute hold
  → Stripe Checkout (Stripe hosts the card form)
  → Stripe webhook to our server
  → one Order, N Tickets, one email, wallet links
Door phone
  → scanner site, installed as a PWA
  → downloaded signed ticket list for offline
  → uploads scans when it has signal
Staff browser
  → admin pages, role checked on every request
Postgres (Neon)
  → the tables in section 3
```

### Database

**Neon Postgres, installed from the Vercel Marketplace.** Postgres is the database. Neon is the hosted version that pairs with Vercel, and it can scale to zero (the database sleeps when nobody is querying, which is what keeps a quiet month cheap).

Use the Free plan for the sample event. Free, as of Neon's plan page updated November 29, 2026, includes 100 compute-hours and 1 GB of storage per project. A compute-hour is an hour of the database being awake at a given size. That is enough to build and rehearse.

When the project outgrows Free, the Launch plan has no monthly minimum. Published rates that day: $0.106 per compute-hour and $0.35 per GB-month of storage. A club-show workload that is awake a few hours a day is on the order of a few dollars a month, not a platform fee. Invoices under $0.50 are not collected. The founder approves the Marketplace install before any connection is made. This plan does not connect it.

Prisma creates the tables. It is free. We commit the migrations (the files that record each table change) so a preview and production cannot drift apart.

### Auth

Phase 1 has no accounts. The buyer types name and email at checkout. Stripe collects the card.

Phase 4 uses Auth.js with an email magic link (a one-time login link). No password. No second vendor. Staff accounts for the door app and the admin desk are invited by a super admin in phase 2 and phase 3, using the same magic link, earlier than public fan signup. That is a small slice of the User table brought forward so door staff can log in. Public fan signup stays in phase 4.

### Email

Keep Brevo. The site already uses it. Ticket email is a transactional message: order number, event, a text fallback, the QR image, and wallet links. It is not a marketing send, and it does not pull in the existing mailing list.

Brevo's Free plan, per Brevo's own plan description, is 300 emails a day, and unused sends do not roll over. A night that issues more tickets than that will stall delivery if the account is still on Free. Brevo Starter starts at $9 per month for 5,000 emails, on the pricing described in Brevo's help center. Confirm the plan the company is actually on before anyone upgrades. The founder approves any upgrade. Do not add Resend, Postmark, or a second email tool.

### Files

Event art for phase 1 can live in the repo, the way the site stores images today. Staff uploads need Vercel Blob (file storage on Vercel). Published Blob storage starts around $0.023 per GB per month, which is cents for posters. Short video in phase 5 is the first storage bill that matters. The founder approves Blob before uploads are turned on. Do not buy it for the sample event if images are committed in the repo.

### What we will not add

- Firebase, or any push provider, until phase 6 says a native app has earned it.
- A paid login product.
- Stripe Connect. Connect is Stripe's toolkit for paying other businesses through your platform. LoveNRnB is the seller. Payouts go to the company bank account on the existing Stripe account. Ambassador commissions, if they return later, are a report and a manual payment, not a second Stripe product.
- A rewrite of the shirt shop. It already takes payment.
- A new SMS vendor. Laylo, if the company uses it, stays a marketing decision outside this build. Ticket delivery is email.

### Stripe environment

All build and preview work uses Stripe test mode, ideally a separate Stripe sandbox (an isolated test account, so test charges cannot touch live shirts or live payouts). No live keys, no live webhook changes, and no production environment-variable edits are part of this plan or its later phases until the founder says a named event may charge real cards.

Use a restricted API key (a key allowed to do only the Stripe actions we list, so a leak cannot issue refunds or change the bank account unless we included that action on purpose). The webhook has its own signing secret. Verify the signature before reading the message. The shop webhook already does this. Ticket fulfillment must do it too, and then actually write the order.

When new Stripe code is written, use the current Stripe API version and the current Node SDK. The copy in the repo today pins an older API version. Leave the live shirt checkout alone while ticket checkout is built beside it.

---

## 5. Payments

### Checkout, not a card form we build

Use **Stripe Checkout**, Stripe's hosted payment page, for phase 1.

The card form is on Stripe's domain. Our server receives the payment result, never the card number. That keeps LoveNRnB out of the strictest card-data rules (PCI: the card industry's rules for anyone who sees a card number).

We do not use the Payment Element (an embeddable card form that sits on our own page) in phase 1. It is the right tool later if the founder wants checkout to look like part of the LoveNRnB page. It is more code, and it does not sell the first ticket any faster. If we add it, it should still be backed by a Checkout Session, not by a hand-rolled charge.

We do not pass a fixed list of payment methods in code. Stripe then shows whatever is turned on in the Dashboard. For the sample event, turn on cards and wallets only. Affirm and similar pay-over-time methods stay off until the founder accepts their higher fee.

Do not extend the current `/api/checkout` route for this. It takes a Stripe price id, always buys quantity 1, and pins payment methods in code. The new flow is the hold, then the session, then the webhook.

### The sale, step by step

1. The fan chooses a tier and a quantity on our page. The page shows one total before they continue.
2. Our server locks the tier, checks remaining admissions, and writes a 30-minute hold. If there are not enough admissions, the fan sees "sold out" and nothing is sent to Stripe.
3. Our server creates a Checkout Session for that hold, with an idempotency key so a double click creates one session. The hold id and the event id go in the session metadata. The session expires when the hold expires.
4. The fan pays on Stripe.
5. Our server handles both `checkout.session.completed` and `checkout.session.async_payment_succeeded`. It issues tickets only when the session's payment status is paid. Delayed methods can fire "completed" while still unpaid. We do not issue tickets in that case.
6. Issuing tickets is one database transaction: mark the Stripe event id as seen, convert the hold, insert the order and the tickets, or stop if that session id already has an order. Then send the email. Sending the email twice is annoying. Creating the tickets twice is a sold-out show that is not sold out.
7. `checkout.session.expired` and a failed async payment release the hold.
8. The thank-you page reads the order and displays it. It does not create anything. A buyer who never lands on that page still has tickets, because step 5 already ran.

### Fees, and who pays them

Stripe's published US price for domestic cards, on Stripe's pricing page, is **2.9% + 30¢** per successful charge, with no monthly fee. On a $45 charge that is about **$1.61**. International cards are higher (Stripe lists an extra 1.5%, plus 1% if a currency conversion happens). Manually keyed cards cost an extra 0.5%. Wallets such as Apple Pay are card payments and use the card rate. These are published list rates, not a quote for our account. Confirm them in the Dashboard before any live price is advertised.

Posh's public help center describes its organizer service fee as 10% + $0.99 per paid ticket, and lets the organizer choose whether the buyer sees it or the company absorbs it. Confirm the live Posh calculator before using that number in a comparison. Do not assume a public rate card matches this account.

Two ways to show price. The software supports both. The sample event uses the first.

| Mode | What the fan sees | What the company keeps on a $45 face, at the published domestic rate |
|---|---|---|
| `all_in` | $45 on the button and $45 at Stripe | About $43.39 after Stripe's $1.61. Tax, if any, is separate. |
| `added_at_checkout` | $45 ticket plus a fee line, and the sum is shown before they leave our page | About $45, if the fee line is set to cover Stripe. The line will be slightly wrong for international and keyed cards, because those rates are not 2.9% + 30¢. |

In 2026 the buyer paid Posh's fee on top of the ticket price. That is the second mode. Whether 2027 repeats it is a founder decision. Until counsel answers the fee-display question in section 11, the safe product behavior is: the first price the fan sees is the amount Stripe will charge, with the breakdown available on the same screen. No surprise line appears only after they click pay.

There is no company "admin fee" in the sample build. If the founder still wants an extra company fee, it is a deliberate line in `added_at_checkout`, shown up front, not a surprise.

### Refunds

The company pays the refund, from the Stripe balance or the bank. Stripe's processing fee on the original charge is generally not returned. If the founder wants the fan fully whole, the company funds the original Stripe fee as well. State that in the refund policy so staff do not promise it by accident.

A refund is issued from our admin, which calls Stripe, and is confirmed by Stripe's refund webhook. The matching tickets go to `refunded` and fail at the door. Inventory can return to the cap if the event is still on sale. That return is a staff choice per refund, defaulting to yes before the event and no after doors.

Fan requests sit in `pending` until a person decides. Nothing auto-approves.

### Disputes (chargebacks)

A dispute is the cardholder telling their bank the charge was wrong. Stripe's pricing page lists a **$15 dispute received fee**, and another **$15 if we submit a response**, and that second $15 comes back if we win. Rare network fees can also apply. The tickets on that charge stop scanning when the dispute opens.

The admin screen stores the evidence we can actually produce: the order, the email delivery, the IP and time of checkout, and any successful check-in. Someone has to answer Stripe before the evidence deadline. The screen does not fight the dispute by itself.

### Tax

Do not turn on Stripe Tax in this build. Stripe Tax calculates tax only where the business has an active registration. Turning the switch on with no registration collects nothing, and it looks like tax is handled. Stripe's Tax pricing page lists **0.5% per transaction** for tax calculated on Checkout, and only where you are registered. There is a separate filing product. Do not buy it here. See the questions in section 11. The 2026 ticket path collected no sales tax in the export the company already has. That is history, not a ruling for the next city.

### Payouts

Stripe pays the company's existing bank account. There is no monthly Stripe fee. The payouts report in phase 3 shows, per event: face, buyer fees, discounts, tax collected, Stripe fees, refunds, dispute amounts, net, pending, and paid out.

Pending means the card network has not released the money. Paid out means it reached the bank. Stripe's typical US timing is often about two business days after a successful charge, and a newer or higher-risk account can be longer. The Dashboard for this account is the only number that counts. Door sales on the night of a show are not cash that night. The CFO confirms the live payout schedule, and whether any financing repayment still comes out of settlements, before anyone plans a bill against that weekend's ticket money.

### Door sales

Phase 1 is online checkout only. How the door takes money is a founder decision (section 10). The data model already has a `door` tier so the choice does not require a redesign. Options, none of them built until chosen:

- Staff open the same checkout on a phone, on the venue's data. No new hardware. Fails if the data fails.
- Cash, written into an order with no Stripe charge, and a ticket issued under the same lock as a comp. Cash does not appear in the Stripe payout. It needs its own line on the sales report.
- Stripe Terminal or Tap to Pay (the phone takes a contactless card). Hardware or a supported phone, plus card-present pricing, which is not the online rate. Get a quote before buying readers. Not in phases 1 or 2.

If the venue requires its own box office, our door tools may not be usable for that show. That is a question per venue, asked before we promise the scanner is the only door.

---

## 6. Tickets

### What the fan receives

One email per order, from a dedicated sending name such as `LoveNRnB Tickets <tickets@mail.lovenrnb.com>`. The exact address follows the DNS decision below. The email contains:

- Event name, venue, doors, date, and age rule
- The order number in text, so the ticket is usable if images are blocked
- One QR per admission
- Apple Wallet and Google Wallet links
- A transfer link, once phase 3 is on. Phase 1 email says transfers are not open yet and gives the support address
- No marketing block

### Apple Wallet and Google Wallet

A wallet pass is the ticket inside Apple Wallet or Google Wallet, so the fan does not hunt for the email at the door.

Apple Wallet needs the **Apple Developer Program, 99 USD per year** (Apple's enrollment page; the local charge can differ). A free Apple account cannot sign passes for the public. Enrolling the company, rather than a person, requires a D-U-N-S number (a business id). That paperwork should start when the fee is approved, because it can lag. The pass type certificate expires and has to be renewed. If it lapses, new passes cannot be signed.

Google's Wallet API pages do not list a per-pass fee. A new issuer account starts in demo mode: passes work for test users and show a test label. Public passes need a business profile and Google's publishing review. Phase 1's proof is a demo pass plus an Apple pass signed in test. Public Google passes wait for that review. Do not promise them on a real on-sale date until the review has cleared.

The scanner, not the pass image, decides entry. A voided or transferred ticket can still be sitting in someone's wallet. It will not scan. Updating the pass so it visibly says VOID is phase 3, together with refunds.

### Offline scanning

Before doors, each scanner downloads a manifest: ticket id, token version, event id, holder name, order number, and the signature, plus the key id needed to check the seal. The manifest itself is signed, so a tampered file fails to load. The phone stores it locally.

Offline, the phone checks the seal and its own list of scans. It admits, or it rejects a duplicate it has already seen. It queues the result.

When the phone is back online it uploads the queue. The server applies "first scan wins" using `scanned_at`, and flags any ticket that was admitted on two phones. The door lead sees that flag on the check-in dashboard. Offline mode cannot see a refund that happened after the download. Staff refresh the manifest at the start of doors and again if the dashboard tells them it is stale. The dashboard shows each phone's manifest version.

### Transfer

The holder opens the link in the email, enters the new person's name and email, and confirms. We increment `token_version`, email the new holder, and revoke the old pass as far as Apple and Google allow. The audit log stores both emails. Default limit, pending the founder: 3 transfers, then the door lead has to do it. The sender does not need an account.

---

## 7. Accessibility, email delivery, security, privacy

### Accessibility

Aim at WCAG 2.2 AA on the buy path and the scanner. WCAG is the common checklist for a page that works with a keyboard, a screen reader, and ordinary vision: labels on fields, visible focus, text errors, and contrast that holds up.

The current site is black and gold. Gold on black often fails contrast. Phase 1 does not restyle the whole marketing site. It does make the event page, the checkout handoff, the email, and the scanner pass the check. Scanner buttons are large enough for a dark door. The order number works when the QR image does not load.

### Email delivery

SPF, DKIM, and DMARC are DNS records (settings on the domain that mail providers check).

- **SPF** lists which servers may send mail for the domain.
- **DKIM** signs the message so it cannot be quietly altered.
- **DMARC** tells Gmail and the others what to do when SPF or DKIM fails, and sends us reports.

Put ticket mail on a subdomain, `mail.lovenrnb.com` (or similar), not on the bare domain. A bad ticket send then does not burn the reputation of everyday company mail. Publish SPF, DKIM, and DMARC for that subdomain before the first real buyer. Transactional mail and newsletter mail use separate streams inside Brevo. The email footer includes a physical mailing address. Marketing messages include a working unsubscribe. Ticket receipts do not, because they are the product the person just bought, and they contain no promo block.

The existing email list is not imported into this system, and it is not emailed from the ticket tool.

### Security

- Card data stays on Stripe. Logs store order ids, not card numbers, and not the full Stripe object.
- Restricted Stripe key. Webhook signature checked. Stripe event id unique.
- The QR signing key is separate from the database password. Both live in Vercel environment variables. Neither is committed.
- Admin and scanner routes check the role on the server, not only by hiding a button.
- Checkout and the scan endpoint are rate-limited (a cap on how many attempts one client gets per minute).
- Comps, refunds, price edits, cap edits, publishes, and overrides write an audit log.
- Preview sites that can issue sample tickets are not linked from the public homepage.
- Before real charges, move Next.js 14.2.5 to the current patched 14 release and retest. That is maintenance, not a rewrite.
- Analytics (the site already loads Google Analytics) must not receive ticket tokens, order secrets, or full buyer lists.

### Privacy

We store the name, email, optional phone, the order, the tickets, and scan times. We do not store a card number. We do not collect a date of birth unless counsel later says an age check requires it. The age rule is shown as text and enforced operationally at the door.

The privacy page today mentions Brevo. Before the first real ticket buyer, update it to mention Stripe, the database host, door scanning, and how to ask for access or deletion. The contact path already on that page can stay.

How long to keep orders and scan logs is an accountant and counsel question (section 11). Do not invent a retention period in code beyond "keep the records until that answer arrives, and do not use them for marketing."

A deleted-account request in phase 4 removes the login and the follows. It does not erase a paid order that the accountant says we must keep. The ticket email stays so the person can still get in.

---

## 8. Roadmap

Each phase ends in a Vercel preview the founder can open. The public site keeps selling through Posh the whole time. Every preview event is:

**SAMPLE: Example Hall Night**
The Example Hall, 100 Sample Street, Houston, TX
Saturday, September 9, 2099, doors 9:00 PM
Artists listed only as "Sample Artist" and "Sample DJ"
A banner on the page: "This is a sample. It is not a real LoveNRnB show."

No phase publishes a real artist, venue, or date. A real event stays `unconfirmed` and off the public site until the founder sets `founder_confirmed`.

### Phase 1. Buy a ticket, get a QR, get a wallet pass

**Clickable:** the sample event page, Stripe test checkout, the ticket email, an Apple pass, a Google demo pass.

**Includes:** venues, events, tiers, caps, sale windows, 30-minute holds, Checkout, idempotent ticket issue, email, wallet passes, the all-in price on the button.

**Leaves out:** the scanner, promo codes, comps, refunds, accounts, the feed, door card readers.

**Test, and the artifacts to keep:**

1. Open the preview URL. Screenshot the sample banner, the tier, and the all-in price.
2. Pay with Stripe's test card `4242 4242 4242 4242`. Save the Checkout receipt.
3. Save the ticket email (file or screenshot) showing the order number, the QR, and both wallet links.
4. Open the Apple pass and the Google demo pass. Screenshot both.
5. Show the database rows: one order, the right number of tickets, one hold in `converted`.
6. Replay the same Stripe webhook. Show that there is still one order.
7. Start a second checkout for the last admissions, do not pay, wait out the 30 minutes (or expire the session in test). Show the admissions available again.
8. Attempt to publish an event whose confirmation flag is still `unconfirmed`. Show that the public page does not list it.

### Phase 2. Door scanner and check-in dashboard

**Clickable:** the scanner on a phone, and a staff page of who is inside.

**Includes:** PWA install, online scan, offline manifest, duplicate rejection, name and order-number lookup, door-lead override, a dashboard of admits and of phones with a stale list. Staff magic-link login for `door` and `door_lead`.

**Test, and the artifacts to keep:**

1. Scan a phase 1 test ticket online. Screenshot "admitted."
2. Scan it again. Screenshot "already scanned" with the first time.
3. Turn the phone to airplane mode, scan a different test ticket, screenshot the offline admit, then reconnect and show that ticket on the dashboard.
4. Scan one ticket on two offline phones. Show the duplicate flag after both upload.
5. Look up a ticket by order number with the camera covered.
6. A door-lead override writes an audit row. A plain door login cannot open refunds.

### Phase 3. Admin: sales, payouts, codes, comps, refunds

**Clickable:** an admin desk on the preview.

**Includes:** create and edit the sample event and its tiers, sales by tier, the Stripe payout report in test mode, promo codes, comps, fan refund requests, staff refunds, transfer from the email link, pass void display. Test-mode payouts are not real money. The report is proven when its numbers match the Stripe test Dashboard for those charges.

**Test, and the artifacts to keep:**

1. Create a tier with a cap of 10. Sell 2 in test. Show 8 left.
2. A promo code for 50% off changes the Stripe total. Save the receipt.
3. Issue a comp. Show a scannable ticket, a $0 order, no Stripe charge, and an audit row naming the staff member.
4. Refund one paid ticket. Show the Stripe test refund and a scan that now rejects.
5. Transfer a ticket. The old QR fails. The new email's QR works.
6. Export or screenshot the payout report next to the Stripe test balance for the same payments.

### Phase 4. Fan accounts, follows, waitlists, presale

**Clickable:** a sample account page, a follow button, a waitlist form, a hidden tier that appears only with a code.

**Includes:** magic-link accounts, order history attached by email, follow an artist and the sample event, waitlist with the marketing box defaulting to off, presale unlock, registration-only events that collect a waitlist and sell nothing.

**Test, and the artifacts to keep:**

1. Join the waitlist with the marketing box unchecked. Show the row, and show that no marketing consent was stored.
2. Open the sample event in a private window. Show that the presale tier is absent. Enter the code. Show the tier. Buy it in test mode.
3. Create an account with the same email as a phase 1 order. The old tickets appear.
4. Follow "Sample Artist." An artist with `is_public` false does not appear in the list.
5. A registration-only sample event accepts an email and has no buy button.

### Phase 5. The feed

**Clickable:** a sample recap on the sample event. Photos, one short clip, comments.

**Includes:** posts, media in Blob (founder approves the storage cost first), comments, hide/report. No music embed that implies a license we do not have. No real artist media.

**Test, and the artifacts to keep:**

1. Post a sample photo and a short sample clip while logged in. Screenshot the feed.
2. Comment. Hide the comment as staff. Show that the public page drops it.
3. Confirm the upload is not on the public site's homepage, only on the sample event.

### Phase 6. A native app, only if it has a job

A native app is an App Store and Play Store install. Phase 6 is a decision, not a default build.

Build it only if, after phases 1 through 4, one of these is true and the founder accepts the cost: Apple or Google will not do something the PWA needs at the door, or push notifications would outperform the email and SMS the company already plans, measured on a real send. The Firebase work on the old branch is not that evidence. A store app also means the Apple Developer fee is doing a second job, plus a Google Play Console registration (Google's one-time fee to list an Android app; confirm the current fee before paying).

Until then, the scanner and the fan pages are the website.

---

## 9. Leaving Posh

Do not turn Posh off for a real show until phase 1 and phase 2 have passed on the sample event, with the artifacts above saved.

Running both systems for the same tier will oversell, because the two caps cannot see each other. Parallel operation means the website can keep showing an event while the buy button still goes to Posh. It does not mean both buttons sell the same tier.

Cutover for the first confirmed event the founder names:

1. Leave Posh as the seller for every show that is already on sale.
2. Rehearse on the sample event in Stripe test mode. Then, only if the founder wants a dress rehearsal with a real card, run one private staff event at a trivial price, in live mode, and refund it. That live-mode step is a separate approval. It is not part of this plan's execution.
3. For the chosen show, pick one seller before the on-sale. Preferred: our site sells, and Posh has no listing for that show.
4. If tickets were already sold on Posh for that show, stop new Posh sales first. Import the Posh holders once, as issued tickets, with a note that they came from Posh. Our cap starts at venue capacity minus those imports. The door uses our scanner only, so staff are not holding two apps. The import is a spreadsheet load with a rehearsal scan of at least ten imported tickets before doors.
5. If a venue contract forces house ticketing, we do not "cut over." We keep Posh or the venue's system for that show, and this platform is not the seller. Ask that question before announcing an on-sale.
6. Rollback: point that event's button back to Posh, or turn sales_mode to `off`. Tickets already issued on our side stay valid and must still scan. We do not delete paid tickets to undo a launch.
7. The shirt shop and the mailing list are not part of the cutover. They stay as they are.

The first real on-sale is its own founder decision, after the tests, and only for a show whose artist, venue, and date are confirmed. This plan does not name that show.

---

## 10. Decisions needed from the founder

1. **Approve the base.** Start from the live website. Leave `claude/lovenrnb-event-app` unmerged. Salvage its ticket ideas, not its code.
2. **Fee display.** Recommend `all_in` until counsel answers: the button price is what the card is charged. Alternative: show face plus a fee line on the same screen, aimed at netting the face after Stripe. Say which one.
3. **Company add-on fee.** 2026 added a company fee on top of the ticket. Recommend none, unless you still want that revenue as a visible line.
4. **Refund policy text.** The tool can refund in full, in part, or only when you approve a request. Recommend: no automatic refunds, staff approve each request, and the public text says what fans can expect. Counsel reviews the words.
5. **Door money**, for the first show that uses our scanner: staff phone checkout, cash plus a log, rented or bought card readers, or the venue box office. Recommend staff phone checkout plus a cash log, and no reader purchase yet.
6. **Pay-over-time** (Affirm and similar). Recommend off for the first on-sale. The fee is higher than cards, and it complicates the first webhook.
7. **Shirt on the ticket.** Recommend the current shop stays the shirt seller. A pickup add-on on the ticket can wait until after the first show on the new system.
8. **Neon.** Approve installing Neon from the Vercel Marketplace, Free plan for the sample. Approve Launch (a few dollars in a busy month, no minimum) only when Free runs out.
9. **Vercel plan.** Confirm whether the project is on Hobby ($0) or Pro ($20 per month). Vercel limits commercial use on Hobby. If this project is on Hobby, approve Pro before real ticket sales.
10. **Brevo plan.** Confirm the current cap. Approve a paid tier only if ticket email would exceed it. A 300-email day cap is too small for a real show.
11. **Apple Developer Program, $99 per year**, when you want Apple Wallet in the phase 1 preview. Enroll as the company, and start the D-U-N-S paperwork at the same time. Google Wallet issuer account: no published fee, demo mode is enough for the test. Approve creating it.
12. **Blob storage.** Not needed for phase 1 if sample art lives in the repo. Approve before staff uploads or before phase 5 video.
13. **Transfers.** Recommend 3 self-serve transfers, then door lead only.
14. **Who may change a price, a cap, or a promo code.** Recommend: staff can draft, and only the founder can publish a price or a cap.
15. **Payout reality.** CFO confirms, from the live Stripe Dashboard, the payout delay and whether any financing repayment still comes out of settlements. Do not assign a bill to a show's ticket cash until that note exists.
16. **First real event.** Named later, only after phase 1 and phase 2 artifacts exist, and only when the artist, venue, and date are confirmed. Not chosen in this document.
17. **Registration-only shows.** Recommend building that mode in phase 4, for official showcases where LoveNRnB cannot sell tickets.

---

## 11. Legal and tax questions

These are questions, not answers.

1. **All-in pricing.** Does the FTC junk-fee rule, or any Texas rule on advertising ticket prices, require that the first price a fan sees include every mandatory fee? Ask counsel. Do not guess. Until they answer, the product shows one total before the fan leaves our page.
2. **Sales tax and admission tax.** In which cities and states must LoveNRnB collect tax on tickets? Is admission taxable there, or exempt? The accountant answers. Stripe Tax stays off until a registration is actually active. A registration is what allows collection. The switch alone collects nothing.
3. **Who files.** If tax is due, does the accountant file it, or do you want Stripe's filing product later? Not part of this build. Stripe Tax's calculation fee (published at 0.5% on Checkout where registered) is a cost only if you turn it on.
4. **Ticket terms.** Refunds, postponement, cancellation, transfers, refused entry, the age rule, and assumed risk. Counsel reviews the text before the first real on-sale. The software should not invent the policy.
5. **Privacy.** Update the privacy policy before the first real buyer. How long must ticket orders be kept for tax? How long may scan logs be kept? Does the Texas privacy law apply to this list? Counsel and the accountant answer. A deletion request must not destroy records they say to keep.
6. **Statement descriptor.** The short name that appears on the fan's card statement. Pick a name the buyer will recognize, to cut disputes. Confirm it in the Stripe account. Counsel does not need to draft it, but the founder does need to choose it.
7. **Text messages.** This plan does not send SMS. If ticket texts are added later, counsel has to clear consent under the telephone rules before the first text. Email consent and text consent are separate.
8. **Phase 5 rights.** No artist photo, performance clip, or music goes on the feed without the rights. That is a counsel and talent question per file, not a default yes.
9. **Accessibility standard.** Recommend WCAG 2.2 AA for the buy path and the scanner. Confirm that is the bar you want to be held to.
10. **Venue contracts.** For each show, can we be the ticket seller, or does the venue require its own system? The answer changes the cutover. It is not something the software can detect.

---

## 12. Paid services

Rough cost, from public prices checked December 1, 2026. None of these are purchased by this plan. The founder approves each spend.

| Service | Why it is here | When the money starts | Rough cost | Approval |
|---|---|---|---|---|
| Vercel | Already hosts the site | Already | Hobby $0, or Pro $20/month. Confirm which plan this project is on. | Approve Pro before real ticket sales if the project is still on Hobby. |
| Neon Postgres | The database | Sample event | Free tier covers rehearsal. Launch is usage-based, no minimum, about a few dollars in a month with a real on-sale. Rates: $0.106 per compute-hour, $0.35 per GB-month. | Approve the Marketplace install. Approve Launch only after Free is too small. |
| Stripe payments | Already the card processor | Test mode is free. Live mode is a later decision. | No monthly fee. Domestic cards 2.9% + 30¢ (about $1.61 on $45). Dispute received $15, plus $15 to respond, and the response fee comes back if you win. | No new contract. Live mode is a separate yes. |
| Stripe Tax | Only if the accountant says to collect | Not in this build | 0.5% per Checkout transaction where you are registered. $0 while it stays off. Filing is a different product. | Do not enable, and do not buy filing, until section 11 is answered. |
| Brevo | Already sends email | Phase 1 ticket mail, if the current cap is too small | Free is 300 emails/day. Starter starts at $9/month for 5,000 emails. | Confirm the live plan. Approve an upgrade only if the cap would block a show. |
| Apple Developer Program | Apple Wallet passes | Phase 1 preview, if you want the pass to install | 99 USD per year. Organization enrollment needs a D-U-N-S number. | Approve before we treat Apple Wallet as part of the preview. |
| Google Wallet issuer | Google Wallet passes | Phase 1 demo pass | No published per-pass fee. Public passes wait on Google's review. | Approve creating the account. No spend expected. |
| Vercel Blob | Staff uploads and, later, video | Phase 3 only if staff upload art. Phase 5 for clips. | About $0.023 per GB-month for storage. Posters are cents. Video is the first real line. | Approve before uploads are switched on. |
| Card readers | Door tap-to-pay | Only if decision 5 picks hardware | A device purchase plus card-present rates. Get a quote. | Separate decision. Not in phases 1 or 2. |
| Auth vendor, Firebase, a second email tool, Stripe Connect | Not recommended | | $0, because we do not buy them | Do not approve. |

DNS records for SPF, DKIM, and DMARC are free if we already control the domain. Prisma, Auth.js, and the scanner PWA add no vendor bill.

---

## 13. What this plan deliberately does not do

- It does not change application code, environment variables, webhooks, or the production site.
- It does not merge, delete, or force-push any branch.
- It does not put a real artist, venue, or date on a page, including a preview page.
- It does not turn on live Stripe charges.
- It does not pick the first real show.
- It does not rebuild the shirt shop, import the mailing list, or launch ads.
