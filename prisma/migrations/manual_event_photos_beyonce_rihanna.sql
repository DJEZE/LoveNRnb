-- Adds the four Beyonce vs. Rihanna photos to the event's gallery. Additive: existing photos are kept.
-- Run in the Neon SQL editor. Step 1 first, to be sure it finds exactly one event.

-- Step 1: should return ONE row.
SELECT id, name, slug, hero_image_url, flyer_url FROM events
WHERE name ILIKE '%rihanna%' AND name ILIKE '%beyonc%';

-- Step 2: the update.
UPDATE events
SET
  hero_image_url = COALESCE(NULLIF(hero_image_url, ''), 'https://www.lovenrnb.com/images/events/beyonce-vs-rihanna/img-01.jpg'),
  flyer_url = (
    COALESCE(CASE WHEN flyer_url ~ '^\s*\[' THEN flyer_url::jsonb ELSE '[]'::jsonb END, '[]'::jsonb)
    || '["https://www.lovenrnb.com/images/events/beyonce-vs-rihanna/img-01.jpg",
         "https://www.lovenrnb.com/images/events/beyonce-vs-rihanna/img-02.jpg",
         "https://www.lovenrnb.com/images/events/beyonce-vs-rihanna/img-03.jpg",
         "https://www.lovenrnb.com/images/events/beyonce-vs-rihanna/img-04.jpg"]'::jsonb
  )::text
WHERE name ILIKE '%rihanna%' AND name ILIKE '%beyonc%';
