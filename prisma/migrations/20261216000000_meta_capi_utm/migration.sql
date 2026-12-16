-- Meta CAPI de-duplication and the two UTM fields not stored yet. Additive only: three nullable columns.
-- Run once in the Neon SQL editor. Safe to run twice.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "capi_purchase_sent_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "utm_content" TEXT;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "utm_term"    TEXT;
