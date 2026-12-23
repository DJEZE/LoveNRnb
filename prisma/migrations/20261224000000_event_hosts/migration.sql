-- Event hosts ("Hosted by ..."). Additive only. Run once in the Neon SQL editor. Safe to run twice.
-- The ticketing platform stays LoveNRnB; the host is who is putting on the event.

CREATE TABLE IF NOT EXISTS "event_hosts" (
  "id"             TEXT PRIMARY KEY,
  "slug"           TEXT NOT NULL,
  "name"           TEXT NOT NULL,
  "brand_slug"     TEXT,
  "logo_url"       TEXT,
  "description"    TEXT,
  "website_url"    TEXT,
  "support_email"  TEXT,
  "active"         BOOLEAN NOT NULL DEFAULT true,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "event_hosts_slug" ON "event_hosts"("slug");

-- One primary host per event, plus any co-hosts.
CREATE TABLE IF NOT EXISTS "event_host_links" (
  "event_id"   TEXT NOT NULL REFERENCES "events"("id"),
  "host_id"    TEXT NOT NULL REFERENCES "event_hosts"("id"),
  "role"       TEXT NOT NULL DEFAULT 'primary',
  "position"   INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("event_id", "host_id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "event_host_links_one_primary" ON "event_host_links"("event_id") WHERE "role" = 'primary';
CREATE INDEX IF NOT EXISTS "event_host_links_host" ON "event_host_links"("host_id");

INSERT INTO "event_hosts" ("id", "slug", "name", "brand_slug", "support_email") VALUES
  ('host_lovenrnb',          'lovenrnb',          'LoveNRnB',          'lovenrnb',          'tickets@lovenrnb.com'),
  ('host_djeze_and_friends', 'djeze-and-friends', 'DJEZE & Friends',   'djeze',             'tickets@lovenrnb.com'),
  ('host_fifty_hospitality', 'fifty-hospitality', 'Fifty Hospitality', 'fifty-hospitality', 'tickets@lovenrnb.com'),
  ('host_off_the_wall',      'off-the-wall',      'Off The Wall',      'offthewall',        'tickets@lovenrnb.com'),
  ('host_closequarterz',     'closequarterz',     'CloseQuarterz',     'closequarterz',     'tickets@lovenrnb.com')
ON CONFLICT ("id") DO NOTHING;

-- Backfill only where the host is already known from the event's brand setting.
-- "collab" events are NOT guessed: they show up as "Host missing" in admin for review.
INSERT INTO "event_host_links" ("event_id", "host_id", "role")
SELECT e."id", CASE e."brand" WHEN 'lovenrnb' THEN 'host_lovenrnb' WHEN 'offthewall' THEN 'host_off_the_wall' END, 'primary'
FROM "events" e
WHERE e."brand" IN ('lovenrnb', 'offthewall')
  AND NOT EXISTS (SELECT 1 FROM "event_host_links" l WHERE l."event_id" = e."id" AND l."role" = 'primary')
ON CONFLICT DO NOTHING;
