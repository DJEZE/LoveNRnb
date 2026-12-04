-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- Existing tiers that already admit more than one person become bundles of that size,
-- so the fee counts each ticket and the two fields stay equal. Capacity math is unchanged.

ALTER TABLE ticket_types
  ADD COLUMN IF NOT EXISTS bundle_size INTEGER NOT NULL DEFAULT 1;

UPDATE ticket_types
SET bundle_size = LEAST(admits, 20)
WHERE admits > 1 AND bundle_size = 1;

ALTER TABLE ticket_types DROP CONSTRAINT IF EXISTS ticket_types_bundle_size_check;
ALTER TABLE ticket_types
  ADD CONSTRAINT ticket_types_bundle_size_check CHECK (bundle_size >= 1 AND bundle_size <= 20);
