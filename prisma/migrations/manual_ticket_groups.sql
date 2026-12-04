-- Additive. Do not run this from the app. Apply it yourself on dev and prod.
-- One group is created for each kind that already exists on an event, named from that kind,
-- and existing tickets are placed in it so the public sheet does not go blank.

CREATE TABLE IF NOT EXISTS ticket_groups (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ticket_groups_event_id_sort_order_idx
  ON ticket_groups (event_id, sort_order);

ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS group_id TEXT;

INSERT INTO ticket_groups (id, event_id, name, description, sort_order, is_hidden, created_at)
SELECT
  'grp_' || substr(md5(event_id || ':' || kind::text), 1, 24),
  event_id,
  CASE kind::text
    WHEN 'ga' THEN 'General admission'
    WHEN 'ga_plus' THEN 'GA+'
    WHEN 'vip' THEN 'VIP'
    WHEN 'early_bird' THEN 'Early bird'
    WHEN 'door' THEN 'Door'
    WHEN 'comp' THEN 'Comp'
    WHEN 'staff' THEN 'Staff'
    WHEN 'group_bundle' THEN 'Group bundle'
    WHEN 'add_on' THEN 'Add-on'
    ELSE initcap(replace(kind::text, '_', ' '))
  END,
  NULL,
  CASE kind::text
    WHEN 'ga' THEN 0
    WHEN 'ga_plus' THEN 1
    WHEN 'early_bird' THEN 2
    WHEN 'vip' THEN 3
    WHEN 'group_bundle' THEN 4
    WHEN 'add_on' THEN 5
    WHEN 'door' THEN 6
    WHEN 'comp' THEN 7
    WHEN 'staff' THEN 8
    ELSE 9
  END,
  FALSE,
  NOW()
FROM ticket_types
GROUP BY event_id, kind
ON CONFLICT (id) DO NOTHING;

UPDATE ticket_types
SET group_id = 'grp_' || substr(md5(event_id || ':' || kind::text), 1, 24)
WHERE group_id IS NULL;

ALTER TABLE ticket_types DROP CONSTRAINT IF EXISTS ticket_types_group_id_fkey;
ALTER TABLE ticket_types
  ADD CONSTRAINT ticket_types_group_id_fkey
  FOREIGN KEY (group_id) REFERENCES ticket_groups(id) ON DELETE RESTRICT;
