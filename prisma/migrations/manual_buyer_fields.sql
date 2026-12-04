-- Additive. Nullable columns only. Do not run this from the app.
-- Apply it yourself on dev and prod before merge.

DO $$
BEGIN
  CREATE TYPE "BuyerGender" AS ENUM ('FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_first_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_last_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_phone TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_gender "BuyerGender";
