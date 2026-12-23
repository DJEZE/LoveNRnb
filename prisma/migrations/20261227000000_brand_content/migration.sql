-- Content for the brand websites (recaps, galleries, videos, press, articles, accomplishments, announcements).
-- One item can be published to one or several sites. Additive only. Safe to run twice.
CREATE TABLE IF NOT EXISTS "brand_content" (
  "id"           TEXT PRIMARY KEY,
  "sites"        TEXT[] NOT NULL DEFAULT '{}',
  "kind"         TEXT NOT NULL,
  "title"        TEXT NOT NULL,
  "summary"      TEXT,
  "body"         TEXT,
  "image_urls"   TEXT[] NOT NULL DEFAULT '{}',
  "video_url"    TEXT,
  "link_url"     TEXT,
  "event_id"     TEXT REFERENCES "events"("id"),
  "published"    BOOLEAN NOT NULL DEFAULT false,
  "published_at" TIMESTAMP(3),
  "sort_order"   INTEGER NOT NULL DEFAULT 0,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "brand_content_sites" ON "brand_content" USING GIN ("sites");
CREATE INDEX IF NOT EXISTS "brand_content_kind" ON "brand_content"("kind", "published_at");
