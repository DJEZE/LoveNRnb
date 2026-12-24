-- Fifty Hospitality Group website: media library, albums, inquiries, subscribers, site stats.
-- Additive only: five new tables, nothing existing is changed. Run once in the Neon SQL editor. Safe to run twice.
-- Site wording and settings are saved in the existing "brand_contents" table (key "fhg-site").

-- Photos and videos already on the brand websites are NOT copied here. A row is either
--   source 'override': changes how an existing item shows on Fifty Hospitality (empty column = keep the original), or
--   source 'manual' / 'youtube': an item added from the admin or a synced YouTube channel.
CREATE TABLE IF NOT EXISTS "fhg_media" (
  "key"          TEXT PRIMARY KEY,
  "source"       TEXT NOT NULL DEFAULT 'override' CHECK ("source" IN ('override','manual','youtube')),
  "kind"         TEXT NOT NULL CHECK ("kind" IN ('photo','video')),
  "url"          TEXT,
  "youtube_id"   TEXT,
  "thumb_url"    TEXT,
  "title"        TEXT,
  "description"  TEXT,
  "alt"          TEXT,
  "brands"       TEXT[],
  "albums"       TEXT[],
  "event_id"     TEXT,
  "category"     TEXT,
  "city"         TEXT,
  "venue"        TEXT,
  "taken_on"     DATE,
  "photographer" TEXT,
  "is_short"     BOOLEAN NOT NULL DEFAULT false,
  "hidden"       BOOLEAN NOT NULL DEFAULT false,
  "published"    BOOLEAN NOT NULL DEFAULT true,
  "featured"     BOOLEAN,
  "homepage"     BOOLEAN,
  "sort_order"   INTEGER,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "fhg_albums" (
  "slug"         TEXT PRIMARY KEY,
  "title"        TEXT,
  "brand"        TEXT,
  "description"  TEXT,
  "cover_url"    TEXT,
  "event_id"     TEXT,
  "event_date"   DATE,
  "venue"        TEXT,
  "city"         TEXT,
  "photographer" TEXT,
  "downloads"    BOOLEAN NOT NULL DEFAULT false,
  "hidden"       BOOLEAN NOT NULL DEFAULT false,
  "featured"     BOOLEAN NOT NULL DEFAULT false,
  "sort_order"   INTEGER,
  "updated_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Business inquiries. Kept apart from marketing subscribers on purpose.
CREATE TABLE IF NOT EXISTS "fhg_inquiries" (
  "id"               TEXT PRIMARY KEY,
  "kind"             TEXT NOT NULL CHECK ("kind" IN ('partnership','contact')),
  "status"           TEXT NOT NULL DEFAULT 'new' CHECK ("status" IN ('new','contacted','meeting_scheduled','proposal_sent','negotiating','closed_won','closed_lost')),
  "name"             TEXT NOT NULL,
  "email"            TEXT NOT NULL,
  "company"          TEXT,
  "job_title"        TEXT,
  "phone"            TEXT,
  "website"          TEXT,
  "partnership_type" TEXT,
  "brand"            TEXT,
  "budget"           TEXT,
  "city"             TEXT,
  "timeline"         TEXT,
  "message"          TEXT NOT NULL,
  "notes"            TEXT,
  "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "fhg_inquiries_status" ON "fhg_inquiries"("kind", "status", "created_at");

CREATE TABLE IF NOT EXISTS "fhg_subscribers" (
  "email"           TEXT PRIMARY KEY,
  "first_name"      TEXT NOT NULL,
  "phone"           TEXT,
  "city"            TEXT,
  "brands"          TEXT[] NOT NULL DEFAULT '{}',
  "email_consent"   BOOLEAN NOT NULL DEFAULT false,
  "sms_consent"     BOOLEAN NOT NULL DEFAULT false,
  "consent_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "pending"         JSONB NOT NULL DEFAULT '[]'::jsonb,
  "sync_status"     TEXT NOT NULL DEFAULT 'pending' CHECK ("sync_status" IN ('pending','done','failed')),
  "sync_note"       TEXT,
  "sync_attempts"   INTEGER NOT NULL DEFAULT 0,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Daily counts only (page, brand, album, video). No visitor details are stored.
CREATE TABLE IF NOT EXISTS "fhg_stats" (
  "day"    DATE NOT NULL,
  "metric" TEXT NOT NULL,
  "key"    TEXT NOT NULL,
  "count"  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("day", "metric", "key")
);
