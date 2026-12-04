-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- Nullable times. Existing events keep scanning with no cutoff until one is set.

ALTER TABLE events ADD COLUMN IF NOT EXISTS scan_opens_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN IF NOT EXISTS scan_cutoff_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS scan_overrides (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS scan_overrides_event_id_idx ON scan_overrides (event_id);
