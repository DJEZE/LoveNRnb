-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- Ensures ticket_groups.sort_order exists, then gives each event a created-at
-- order only when every group on that event is still at the default 0.
-- An order an admin has already saved is left alone, and running this again
-- does not rewrite it.

ALTER TABLE ticket_groups
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ticket_groups_event_id_sort_order_idx
  ON ticket_groups (event_id, sort_order);

WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY event_id
      ORDER BY created_at ASC, id ASC
    ) - 1 AS next_order
  FROM ticket_groups
)
UPDATE ticket_groups AS tg
SET sort_order = ranked.next_order
FROM ranked
WHERE tg.id = ranked.id
  AND NOT EXISTS (
    SELECT 1
    FROM ticket_groups AS sibling
    WHERE sibling.event_id = tg.event_id
      AND sibling.sort_order <> 0
  );
