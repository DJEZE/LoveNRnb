-- Nightlife: guestlists, VIP sections, reservations, promoters. Additive only. Run once in Neon. Safe to run twice.
-- Money is integer cents; commission is basis points (1000 = 10%).

-- Per-event nightlife settings (guestlist cutoff and cap).
CREATE TABLE IF NOT EXISTS "nightlife_event_settings" (
  "event_id"             TEXT PRIMARY KEY REFERENCES "events"("id"),
  "guestlist_open"       BOOLEAN NOT NULL DEFAULT true,
  "guestlist_cutoff_at"  TIMESTAMP(3),
  "guestlist_cap"        INTEGER,
  "guestlist_note"       TEXT,
  "updated_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- VIP sections / tables for an event. The reservation fee is separate from the bottle minimum.
CREATE TABLE IF NOT EXISTS "nightlife_sections" (
  "id"                   TEXT PRIMARY KEY,
  "event_id"             TEXT NOT NULL REFERENCES "events"("id"),
  "name"                 TEXT NOT NULL,
  "capacity"             INTEGER NOT NULL DEFAULT 6,
  "quantity"             INTEGER NOT NULL DEFAULT 1,
  "reservation_fee_cents" INTEGER NOT NULL DEFAULT 0,
  "bottle_minimum_cents" INTEGER NOT NULL DEFAULT 0,
  "included_admissions"  INTEGER NOT NULL DEFAULT 0,
  "conditions"           TEXT,
  "map_url"              TEXT,
  "birthday_fee_waived"  BOOLEAN NOT NULL DEFAULT false,
  "active"               BOOLEAN NOT NULL DEFAULT true,
  "sort_order"           INTEGER NOT NULL DEFAULT 0,
  "created_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "nightlife_sections_event" ON "nightlife_sections"("event_id");

CREATE TABLE IF NOT EXISTS "promoters" (
  "id"              TEXT PRIMARY KEY,
  "code"            TEXT NOT NULL,
  "name"            TEXT NOT NULL,
  "email"           TEXT,
  "phone"           TEXT,
  "section_commission_bps" INTEGER NOT NULL DEFAULT 0,
  "guest_bounty_cents"     INTEGER NOT NULL DEFAULT 0,
  "active"          BOOLEAN NOT NULL DEFAULT true,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "promoters_code" ON "promoters"("code");

-- Every guestlist sign-up, section reservation, birthday request, team application and contact message.
CREATE TABLE IF NOT EXISTS "nightlife_requests" (
  "id"            TEXT PRIMARY KEY,
  "kind"          TEXT NOT NULL,
  "site"          TEXT NOT NULL,
  "event_id"      TEXT REFERENCES "events"("id"),
  "section_id"    TEXT REFERENCES "nightlife_sections"("id"),
  "promoter_id"   TEXT REFERENCES "promoters"("id"),
  "name"          TEXT NOT NULL,
  "email"         TEXT NOT NULL,
  "phone"         TEXT,
  "party_size"    INTEGER NOT NULL DEFAULT 1,
  "occasion"      TEXT,
  "message"       TEXT,
  "status"        TEXT NOT NULL DEFAULT 'pending',
  "admin_note"    TEXT,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "nightlife_requests_event" ON "nightlife_requests"("event_id", "kind");
CREATE INDEX IF NOT EXISTS "nightlife_requests_promoter" ON "nightlife_requests"("promoter_id");
CREATE INDEX IF NOT EXISTS "nightlife_requests_kind" ON "nightlife_requests"("kind", "created_at");
