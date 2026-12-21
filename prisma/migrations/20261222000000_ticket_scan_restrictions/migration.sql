-- Per-ticket-type scan restrictions ("Ladies Free RSVP: valid until 11:00 PM"). Additive only.
-- Independent of ticket sale times (sale_starts_at / sale_ends_at). Times are stored in UTC.
-- Run once in the Neon SQL editor. Safe to run twice.
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "scan_restricted"       BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "scan_opens_at"         TIMESTAMP(3);
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "scan_cutoff_at"        TIMESTAMP(3);
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "scan_override_allowed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "scan_expired_message"  TEXT;

-- Rejected scans because of the window (they never check a ticket in).
CREATE TABLE IF NOT EXISTS "ticket_scan_attempts" (
  "id"             TEXT PRIMARY KEY,
  "ticket_id"      TEXT NOT NULL,
  "ticket_type_id" TEXT NOT NULL,
  "event_id"       TEXT NOT NULL,
  "outcome"        TEXT NOT NULL,           -- 'expired' | 'not_open'
  "scanned_by"     TEXT,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ticket_scan_attempts_event_type" ON "ticket_scan_attempts"("event_id", "ticket_type_id");

-- Admin approvals of a ticket outside its window, with the reason.
CREATE TABLE IF NOT EXISTS "ticket_scan_overrides" (
  "id"             TEXT PRIMARY KEY,
  "ticket_id"      TEXT NOT NULL,
  "ticket_type_id" TEXT NOT NULL,
  "event_id"       TEXT NOT NULL,
  "admin_email"    TEXT NOT NULL,
  "reason"         TEXT NOT NULL,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ticket_scan_overrides_event_type" ON "ticket_scan_overrides"("event_id", "ticket_type_id");
