-- Additive only. Do not run this from the app.
-- Apply it yourself on dev and prod before this code is deployed.
-- show_guestlist: public guestlist card on the event page. Default on.
-- show_on_guestlist: fan account setting. Default on. Off hides that fan from the list.
-- image_url: profile photo when the fan has one. Nullable.

ALTER TABLE events ADD COLUMN IF NOT EXISTS show_guestlist BOOLEAN DEFAULT true NOT NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS show_on_guestlist BOOLEAN DEFAULT true NOT NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS image_url TEXT;
