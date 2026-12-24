-- FIFTY FRIDAYS: recurring nightlife. Additive only: new tables, nothing existing is changed.
-- Run once in the Neon SQL editor. Safe to run twice. Money is integer cents; percentages are basis points.

CREATE TABLE IF NOT EXISTS "recurring_experiences" (
  "id"            TEXT PRIMARY KEY,
  "slug"          TEXT NOT NULL UNIQUE,
  "name"          TEXT NOT NULL,
  "organization"  TEXT NOT NULL,
  "status"        TEXT NOT NULL DEFAULT 'draft' CHECK ("status" IN ('draft','live')),
  "paused"        BOOLEAN NOT NULL DEFAULT false,
  "timezone"      TEXT NOT NULL,
  "start_date"    DATE NOT NULL,
  "booking_weeks" INTEGER NOT NULL DEFAULT 8 CHECK ("booking_weeks" BETWEEN 1 AND 26),
  "venue_id"      TEXT REFERENCES "venues"("id"),
  "template"      JSONB NOT NULL,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One row per Friday. The unique date is what stops duplicate Fridays, however often the schedule runs.
-- "settings" is a copy of the template taken when the Friday is created: later template edits never touch it.
CREATE TABLE IF NOT EXISTS "experience_sessions" (
  "id"            TEXT PRIMARY KEY,
  "experience_id" TEXT NOT NULL REFERENCES "recurring_experiences"("id"),
  "session_date"  DATE NOT NULL,
  "event_id"      TEXT NOT NULL UNIQUE REFERENCES "events"("id"),
  "status"        TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open','closed','canceled')),
  "settings"      JSONB NOT NULL,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("experience_id", "session_date")
);

-- 32 rows per Friday. Each section is its own one-of-a-kind ticket type, so the ticketing engine's row locks,
-- expiring holds and sold_count <= inventory_cap rule protect it.
CREATE TABLE IF NOT EXISTS "session_sections" (
  "session_id"     TEXT NOT NULL REFERENCES "experience_sessions"("id"),
  "code"           TEXT NOT NULL,
  "ticket_type_id" TEXT NOT NULL UNIQUE REFERENCES "ticket_types"("id"),
  "bottle_minimum" INTEGER NOT NULL,
  "guests"         INTEGER NOT NULL,
  "blocked"        BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY ("session_id", "code")
);

-- Admission ticket types of a Friday ("ladies", "ga", "guestlist" ...).
CREATE TABLE IF NOT EXISTS "session_admissions" (
  "session_id"     TEXT NOT NULL REFERENCES "experience_sessions"("id"),
  "key"            TEXT NOT NULL,
  "ticket_type_id" TEXT NOT NULL UNIQUE REFERENCES "ticket_types"("id"),
  PRIMARY KEY ("session_id", "key")
);

-- FIFTY FRIDAYS side of a promoter (the person lives in "promoters", shared with Admin > Nightlife).
CREATE TABLE IF NOT EXISTS "experience_members" (
  "id"            TEXT PRIMARY KEY,
  "experience_id" TEXT NOT NULL REFERENCES "recurring_experiences"("id"),
  "role"          TEXT NOT NULL CHECK ("role" IN ('admin','lead','promoter','door','venue')),
  "email"         TEXT NOT NULL,
  "name"          TEXT NOT NULL,
  "clerk_user_id" TEXT,
  "promoter_id"   TEXT REFERENCES "promoters"("id"),
  "active"        BOOLEAN NOT NULL DEFAULT true,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("experience_id", "email", "role")
);
CREATE INDEX IF NOT EXISTS "experience_members_clerk" ON "experience_members"("clerk_user_id");

-- Every RSVP, admission purchase, section and celebration: the details the ticket order has no room for.
CREATE TABLE IF NOT EXISTS "experience_bookings" (
  "id"               TEXT PRIMARY KEY,
  "booking_key"      TEXT NOT NULL UNIQUE,
  "session_id"       TEXT NOT NULL REFERENCES "experience_sessions"("id"),
  "kind"             TEXT NOT NULL CHECK ("kind" IN ('ladies_rsvp','admission','section','celebration','guestlist','comp')),
  "status"           TEXT NOT NULL CHECK ("status" IN ('pending_payment','pending_approval','confirmed','checked_in','declined','canceled','refunded','expired','converted')),
  "section_code"     TEXT,
  "hold_id"          TEXT,
  "order_id"         TEXT UNIQUE REFERENCES "orders"("id"),
  "name"             TEXT NOT NULL,
  "email"            TEXT NOT NULL,
  "phone"            TEXT,
  "party_size"       INTEGER NOT NULL DEFAULT 1,
  "quantity"         INTEGER NOT NULL DEFAULT 1,
  "occasion"         TEXT,
  "notes"            TEXT,
  "email_consent"    BOOLEAN NOT NULL DEFAULT false,
  "sms_consent"      BOOLEAN NOT NULL DEFAULT false,
  "terms_at"         TIMESTAMP(3),
  "promoter_id"      TEXT REFERENCES "promoters"("id"),
  "face_cents"       INTEGER NOT NULL DEFAULT 0,
  "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "experience_bookings_session" ON "experience_bookings"("session_id", "kind", "status");
CREATE INDEX IF NOT EXISTS "experience_bookings_promoter" ON "experience_bookings"("promoter_id");
-- Second lock on double booking: one live reservation per section per Friday, enforced by the database.
CREATE UNIQUE INDEX IF NOT EXISTS "experience_bookings_one_per_section" ON "experience_bookings"("session_id", "section_code")
  WHERE "section_code" IS NOT NULL AND "status" IN ('pending_approval','confirmed','checked_in');

CREATE TABLE IF NOT EXISTS "promoter_commissions" (
  "id"           TEXT PRIMARY KEY,
  "booking_id"   TEXT NOT NULL UNIQUE REFERENCES "experience_bookings"("id"),
  "promoter_id"  TEXT NOT NULL REFERENCES "promoters"("id"),
  "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" >= 0),
  "status"       TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending','earned','approved','paid','reversed')),
  "paid_at"      TIMESTAMP(3),
  "reference"    TEXT,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "promoter_commissions_promoter" ON "promoter_commissions"("promoter_id", "status");

-- What staff report for a Friday. NULL bar sales = not reported yet (never shown as $0).
CREATE TABLE IF NOT EXISTS "session_finance" (
  "session_id"           TEXT PRIMARY KEY REFERENCES "experience_sessions"("id"),
  "section_bottle_cents" INTEGER,
  "general_bar_cents"    INTEGER,
  "sponsorship_cents"    INTEGER NOT NULL DEFAULT 0,
  "other_revenue_cents"  INTEGER NOT NULL DEFAULT 0,
  "expenses"             JSONB NOT NULL,
  "bar_terms"            JSONB NOT NULL,
  "updated_by"           TEXT,
  "updated_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Brevo / Laylo work queue. dedupe_key stops the same contact update being queued twice.
CREATE TABLE IF NOT EXISTS "marketing_sync_jobs" (
  "id"              TEXT PRIMARY KEY,
  "dedupe_key"      TEXT NOT NULL UNIQUE,
  "provider"        TEXT NOT NULL CHECK ("provider" IN ('brevo','laylo')),
  "booking_id"      TEXT NOT NULL REFERENCES "experience_bookings"("id"),
  "status"          TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending','running','done','failed','skipped')),
  "attempts"        INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note"            TEXT,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "marketing_sync_jobs_due" ON "marketing_sync_jobs"("status", "next_attempt_at");

CREATE TABLE IF NOT EXISTS "experience_audit_log" (
  "id"            TEXT PRIMARY KEY,
  "experience_id" TEXT NOT NULL REFERENCES "recurring_experiences"("id"),
  "actor"         TEXT NOT NULL,
  "action"        TEXT NOT NULL,
  "target"        TEXT,
  "detail"        JSONB,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "experience_audit_log_time" ON "experience_audit_log"("experience_id", "created_at");

INSERT INTO "event_hosts" ("id", "slug", "name", "brand_slug", "support_email") VALUES
  ('host_fifty_fridays', 'fifty-fridays', 'FIFTY FRIDAYS by Fifty Hospitality', 'fifty-hospitality', 'tickets@lovenrnb.com')
ON CONFLICT ("id") DO NOTHING;
