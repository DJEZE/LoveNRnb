-- Turns on the automatic release for 20 existing tiers. Changes nothing else: no price, fee, inventory, sale date or order.
-- Needs the auto_release column (20270101000000_ticket_auto_release). Safe to run twice.
-- Every other hidden ticket stays hidden, including the closed LADIES BOGO (cmxvch36s000ekx08l6do6pla).
UPDATE "ticket_types" SET "auto_release" = true
WHERE "visibility" = 'hidden' AND "scheduled_release_at" IS NOT NULL AND "id" IN (
  -- DJEZE & Friends
  'cmyc7nyti0003js07vtwfgvgd', 'cmyc8ld6s0003l8084bw12bhe', 'cmyc7nz990005js07ulkos8t4', 'cmyc8lds20005l808scydw0dk',
  'cmyc7nzpa0007js07732bxttu', 'cmyc8le9r0007l808uvtw02mg', 'cmyc8lehb0009l808dl6bp28t', 'cmyc7o29w0009js07rdkuyi5t',
  -- Beyoncé vs. Rihanna Night
  'cmyc72z7d0003l208b7uzx11e', 'cmyc72zv30005l208tkqbxk69', 'cmyc730c20007l208bv72oyrl', 'cmyc730m40009l2080kyicak5',
  -- Brent Faiyaz vs Bryson Tiller Night
  'cmyc731es000bl208amq1hl2z', 'cmyc8lgjx000bl808xyzkmox4', 'cmyc731ni000dl208c7rml0i9', 'cmyc8lgye000dl808h52uvg5x',
  'cmyc73210000fl2082e905rzm', 'cmyc8lhc9000fl808xkjx1kg8', 'cmyc8lhnu000hl808s2egtd2h', 'cmyc732hy000hl2083n8u03z3'
);

-- Check: this should list exactly 20 tickets, with the release times in Central.
SELECT e."name" AS event, t."name" AS ticket, t."price_cents" / 100.0 AS price,
  to_char(t."scheduled_release_at" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Chicago', 'Mon DD YYYY HH12:MI AM') AS shows_at_central,
  to_char(t."sale_starts_at" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Chicago', 'Mon DD YYYY HH12:MI AM') AS sale_starts_central,
  to_char(t."sale_ends_at" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Chicago', 'Mon DD YYYY HH12:MI AM') AS sale_ends_central
FROM "ticket_types" t JOIN "events" e ON e."id" = t."event_id"
WHERE t."auto_release" ORDER BY t."scheduled_release_at", e."name", t."price_cents";
