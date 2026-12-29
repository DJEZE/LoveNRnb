-- Event Overview: page visits per event, and a switch for in-person payments. Additive only.
-- Run once in the Neon SQL editor BEFORE this version of the website goes live. Safe to run twice.
-- In-person payments start turned on for every event, so nothing changes at the door.
ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "in_person_payments_enabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "event_daily_views" (
  "id" TEXT PRIMARY KEY,
  "event_id" TEXT NOT NULL REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" TEXT NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  "web_views" INTEGER NOT NULL DEFAULT 0,
  "app_views" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS "event_daily_views_event_id_day_key" ON "event_daily_views"("event_id", "day");

CREATE TABLE IF NOT EXISTS "event_tracking_link_views" (
  "id" TEXT PRIMARY KEY,
  "event_id" TEXT NOT NULL REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "ref" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS "event_tracking_link_views_event_id_ref_day_key" ON "event_tracking_link_views"("event_id", "ref", "day");
