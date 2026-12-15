-- Staff + door mode. Additive only: two new tables, nothing existing is changed.
-- Run once in the Neon SQL editor before using Admin portal / Door mode in the app.

-- One-time tokens that open the web admin from the app (60 second life, single use).
CREATE TABLE IF NOT EXISTS "admin_handoff_tokens" (
  "id"            TEXT PRIMARY KEY,
  "token_hash"    TEXT NOT NULL,
  "admin_user_id" TEXT NOT NULL,
  "expires_at"    TIMESTAMP(3) NOT NULL,
  "used_at"       TIMESTAMP(3),
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "admin_handoff_tokens_token_hash_key" ON "admin_handoff_tokens"("token_hash");

-- Marks an order as sold at the door and who sold it (used for the admin report).
CREATE TABLE IF NOT EXISTS "door_sales" (
  "order_id"   TEXT PRIMARY KEY,
  "staff_email" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
