-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- Existing free-text age_policy values become 21 only when the text clearly says 21.
-- Everything else, including "18+" and the sample event line, becomes 18.
-- The public page keeps showing "18+" or "21+".

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS age_minimum INTEGER NOT NULL DEFAULT 21;

UPDATE events
SET age_minimum = CASE
  WHEN age_policy ~ '(^|[^0-9])21([^0-9]|$)' THEN 21
  ELSE 18
END;

UPDATE events
SET age_policy = CASE
  WHEN age_minimum = 21 THEN '21+'
  ELSE '18+'
END;

ALTER TABLE events DROP CONSTRAINT IF EXISTS events_age_minimum_check;
ALTER TABLE events
  ADD CONSTRAINT events_age_minimum_check CHECK (age_minimum IN (18, 21));
