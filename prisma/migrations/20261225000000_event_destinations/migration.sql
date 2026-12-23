-- Extra brand websites an event is listed on ("also show on DJEZE.com"). Additive only. Safe to run twice.
-- The event's hosts already list it on their own brand sites; this adds more. Every listing is the SAME event:
-- one record, one inventory, one set of orders.
CREATE TABLE IF NOT EXISTS "event_destinations" (
  "event_id"   TEXT NOT NULL REFERENCES "events"("id"),
  "site"       TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("event_id", "site")
);
CREATE INDEX IF NOT EXISTS "event_destinations_site" ON "event_destinations"("site");
