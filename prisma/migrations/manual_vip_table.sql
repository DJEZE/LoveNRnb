-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- A table issues one QR code. The buyer fee counts six guests. This flag is not a guest count.

ALTER TABLE ticket_types
  ADD COLUMN IF NOT EXISTS is_table BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE ticket_types AS tier
SET is_table = TRUE
FROM ticket_groups AS grp, events AS event
WHERE tier.group_id = grp.id
  AND tier.event_id = event.id
  AND event.slug = 'lovenrnb-the-valentine-s-experience'
  AND tier.name = 'VIP Tables'
  AND grp.name = 'VIP TABLES';
