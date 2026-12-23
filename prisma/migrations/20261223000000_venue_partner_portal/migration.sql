-- Venue Partner Portal. Additive only: new tables, nothing existing is changed.
-- Run once in the Neon SQL editor. Safe to run twice. Money is integer cents; percentages are basis points (5000 = 50%).

-- Partner settings for a venue (branding, capacity). venue_id is the venues.id the events point at.
CREATE TABLE IF NOT EXISTS "venue_partner_profiles" (
  "venue_id"      TEXT PRIMARY KEY REFERENCES "venues"("id"),
  "display_name"  TEXT NOT NULL,
  "logo_url"      TEXT,
  "capacity"      INTEGER,
  "age_policy"    TEXT,
  "active"        BOOLEAN NOT NULL DEFAULT true,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- People allowed into a venue's dashboard. Signed in with Clerk; bound to their Clerk user on first sign-in.
CREATE TABLE IF NOT EXISTS "venue_partner_users" (
  "id"             TEXT PRIMARY KEY,
  "venue_id"       TEXT NOT NULL REFERENCES "venues"("id"),
  "email"          TEXT NOT NULL,
  "name"           TEXT,
  "clerk_user_id"  TEXT,
  "active"         BOOLEAN NOT NULL DEFAULT true,
  "invited_by"     TEXT,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deactivated_at" TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "venue_partner_users_venue_email" ON "venue_partner_users"("venue_id", "email");
CREATE INDEX IF NOT EXISTS "venue_partner_users_clerk" ON "venue_partner_users"("clerk_user_id");
CREATE INDEX IF NOT EXISTS "venue_partner_users_email" ON "venue_partner_users"("email");

CREATE TABLE IF NOT EXISTS "venue_partner_access_log" (
  "id"         TEXT PRIMARY KEY,
  "user_id"    TEXT NOT NULL,
  "venue_id"   TEXT NOT NULL,
  "path"       TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "venue_partner_access_log_venue" ON "venue_partner_access_log"("venue_id", "created_at");

-- Revenue-sharing agreements. Never edited in place: a change makes a new version and retires the old one,
-- so settlements already calculated keep the terms they were made with.
CREATE TABLE IF NOT EXISTS "venue_agreements" (
  "id"                TEXT PRIMARY KEY,
  "venue_id"          TEXT NOT NULL REFERENCES "venues"("id"),
  "family_id"         TEXT NOT NULL,
  "version"           INTEGER NOT NULL,
  "name"              TEXT NOT NULL,
  "terms"             JSONB NOT NULL,
  "created_by"        TEXT,
  "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "superseded_at"     TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "venue_agreements_family_version" ON "venue_agreements"("family_id", "version");
CREATE INDEX IF NOT EXISTS "venue_agreements_venue" ON "venue_agreements"("venue_id");

-- Which agreement family applies to an event, and the event's series label. Set by an admin, never automatic.
CREATE TABLE IF NOT EXISTS "venue_event_terms" (
  "event_id"          TEXT PRIMARY KEY REFERENCES "events"("id"),
  "agreement_family"  TEXT,
  "series"            TEXT,
  "updated_by"        TEXT,
  "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Money that happened outside the ticketing platform (cash door, outside card readers, bar), entered by admins.
CREATE TABLE IF NOT EXISTS "venue_external_revenue" (
  "id"            TEXT PRIMARY KEY,
  "event_id"      TEXT NOT NULL REFERENCES "events"("id"),
  "kind"          TEXT NOT NULL,
  "amount_cents"  INTEGER NOT NULL,
  "collected_by"  TEXT NOT NULL DEFAULT 'venue',
  "label"         TEXT,
  "status"        TEXT NOT NULL DEFAULT 'reported',
  "entered_by"    TEXT NOT NULL,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voided_at"     TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "venue_external_revenue_event" ON "venue_external_revenue"("event_id");

CREATE TABLE IF NOT EXISTS "venue_settlements" (
  "id"                 TEXT PRIMARY KEY,
  "event_id"           TEXT NOT NULL REFERENCES "events"("id"),
  "venue_id"           TEXT NOT NULL REFERENCES "venues"("id"),
  "agreement_id"       TEXT REFERENCES "venue_agreements"("id"),
  "snapshot"           JSONB NOT NULL,
  "total_cents"        INTEGER NOT NULL,
  "paying_party"       TEXT NOT NULL,
  "receiving_party"    TEXT NOT NULL,
  "status"             TEXT NOT NULL DEFAULT 'pending',
  "paid_cents"         INTEGER NOT NULL DEFAULT 0,
  "settlement_date"    TIMESTAMP(3),
  "payment_reference"  TEXT,
  "created_by"         TEXT,
  "created_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "venue_settlements_venue" ON "venue_settlements"("venue_id");
CREATE INDEX IF NOT EXISTS "venue_settlements_event" ON "venue_settlements"("event_id");

CREATE TABLE IF NOT EXISTS "venue_settlement_audit" (
  "id"             TEXT PRIMARY KEY,
  "settlement_id"  TEXT NOT NULL REFERENCES "venue_settlements"("id"),
  "actor"          TEXT NOT NULL,
  "action"         TEXT NOT NULL,
  "detail"         JSONB,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "venue_settlement_audit_settlement" ON "venue_settlement_audit"("settlement_id");
