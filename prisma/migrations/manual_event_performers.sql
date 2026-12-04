-- Additive. New table only. Do not run this from the app.
-- Apply it yourself on dev and prod before merge.

CREATE TABLE IF NOT EXISTS event_performers (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  photo_url TEXT,
  link_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS event_performers_event_id_sort_order_idx
  ON event_performers (event_id, sort_order);
