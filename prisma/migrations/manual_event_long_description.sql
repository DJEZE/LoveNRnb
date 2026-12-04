-- Additive. New column only. Do not run this from the app.
-- Apply it yourself on dev and prod before merge.
-- Nullable text. Existing events are unchanged. An empty value stays null.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS long_description TEXT;
