-- CreateEnum
CREATE TYPE "TicketVisibility" AS ENUM ('public', 'hidden', 'access_code');

-- AlterTable events: add new organizer fields
ALTER TABLE "events"
  ADD COLUMN "dress_code" TEXT,
  ADD COLUMN "terms_and_conditions" TEXT,
  ADD COLUMN "admission_cap" INTEGER,
  ADD COLUMN "flyer_url" TEXT;

-- AlterTable ticket_types: add visibility and advanced scheduling fields
ALTER TABLE "ticket_types"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "visibility" "TicketVisibility" NOT NULL DEFAULT 'public',
  ADD COLUMN "access_code" TEXT,
  ADD COLUMN "scheduled_release_at" TIMESTAMP(3),
  ADD COLUMN "releases_after_type_id" TEXT,
  ADD COLUMN "promo_code_eligible" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable tickets: add check-in tracking fields
ALTER TABLE "tickets"
  ADD COLUMN "checked_in_at" TIMESTAMP(3),
  ADD COLUMN "checked_in_by" TEXT;

-- Remove unique constraint on inventory_holds.stripe_checkout_session_id
-- (multi-tier orders share one Stripe session across multiple holds)
DROP INDEX IF EXISTS "inventory_holds_stripe_checkout_session_id_key";

-- Add non-unique index instead
CREATE INDEX IF NOT EXISTS "inventory_holds_stripe_checkout_session_id_idx"
  ON "inventory_holds"("stripe_checkout_session_id");

-- CreateTable promo_codes
CREATE TABLE "promo_codes" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discount_type" TEXT NOT NULL,
    "discount_value" INTEGER NOT NULL,
    "max_uses" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable admin_users
CREATE TABLE "admin_users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'admin',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable admin_sessions
CREATE TABLE "admin_sessions" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "admin_user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "promo_codes_event_id_code_key" ON "promo_codes"("event_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_token_key" ON "admin_sessions"("token");

-- CreateIndex
CREATE INDEX "admin_sessions_token_idx" ON "admin_sessions"("token");

-- AddForeignKey
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_user_id_fkey"
  FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
