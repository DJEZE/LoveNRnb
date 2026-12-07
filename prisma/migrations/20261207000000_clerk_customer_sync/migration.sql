-- Additive Clerk customer profile. Apply this on Neon before the app deploy.
-- No drops, renames, or type changes.

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "clerk_user_id" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "customers_clerk_user_id_key" ON "customers" ("clerk_user_id");

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "marketing_consent_at" TIMESTAMPTZ;

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "referral_code" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "customers_referral_code_key" ON "customers" ("referral_code");

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "referred_by_customer_id" TEXT;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customers_referred_by_customer_id_fkey'
  ) THEN
    ALTER TABLE "customers"
      ADD CONSTRAINT "customers_referred_by_customer_id_fkey"
      FOREIGN KEY ("referred_by_customer_id") REFERENCES "customers"("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "saved_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "customer_id" TEXT NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE,
  "event_id" TEXT NOT NULL REFERENCES "events"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS "saved_events_customer_id_event_id_key" ON "saved_events" ("customer_id", "event_id");
CREATE INDEX IF NOT EXISTS "saved_events_customer_id_idx" ON "saved_events" ("customer_id");

CREATE TABLE IF NOT EXISTS "order_claim_codes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "order_id" TEXT NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "code_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "order_claim_codes_order_id_idx" ON "order_claim_codes" ("order_id");

CREATE OR REPLACE VIEW "customer_value" AS
SELECT
  c.id AS customer_id,
  c.clerk_user_id,
  c.referral_code,
  COALESCE(agg.lifetime_value_cents, 0) AS lifetime_value_cents,
  COALESCE(agg.order_count, 0) AS order_count,
  agg.last_order_at,
  COALESCE(agg.checked_in_count, 0) AS checked_in_count,
  CASE
    WHEN COALESCE(agg.lifetime_value_cents, 0) >= 50000 THEN 'insider'
    WHEN COALESCE(agg.lifetime_value_cents, 0) >= 10000 THEN 'loyal'
    WHEN COALESCE(agg.order_count, 0) >= 1 THEN 'regular'
    ELSE 'new'
  END AS loyalty_tier
FROM customers c
LEFT JOIN (
  SELECT
    o.customer_id,
    SUM(GREATEST(0, o.total_cents - COALESCE(rf.refunded_cents, 0)))::int AS lifetime_value_cents,
    COUNT(*)::int AS order_count,
    MAX(o.paid_at) AS last_order_at,
    COALESCE(SUM(ci.checked_in_count), 0)::int AS checked_in_count
  FROM orders o
  LEFT JOIN (
    SELECT order_id, SUM(amount_cents)::int AS refunded_cents
    FROM refunds
    GROUP BY order_id
  ) rf ON rf.order_id = o.id
  LEFT JOIN (
    SELECT order_id, COUNT(*)::int AS checked_in_count
    FROM tickets
    WHERE status = 'checked_in'
    GROUP BY order_id
  ) ci ON ci.order_id = o.id
  WHERE o.customer_id IS NOT NULL
    AND o.status = 'paid'
  GROUP BY o.customer_id
) agg ON agg.customer_id = c.id;

CREATE OR REPLACE VIEW "recommendation_signals" AS
SELECT o.customer_id, o.event_id, 'purchased'::text AS signal, COALESCE(o.paid_at, o.created_at) AS occurred_at
FROM orders o
WHERE o.customer_id IS NOT NULL AND o.status = 'paid'
UNION ALL
SELECT o.customer_id, t.event_id, 'checked_in'::text, t.checked_in_at
FROM tickets t
JOIN orders o ON o.id = t.order_id
WHERE o.customer_id IS NOT NULL AND t.status = 'checked_in' AND t.checked_in_at IS NOT NULL
UNION ALL
SELECT s.customer_id, s.event_id, 'saved'::text, s.created_at
FROM saved_events s;
