-- Additive. Nullable column only. Do not run this from the app.
-- Apply it yourself on dev and prod before merge.

ALTER TABLE events ADD COLUMN IF NOT EXISTS spotify_track_url TEXT;
