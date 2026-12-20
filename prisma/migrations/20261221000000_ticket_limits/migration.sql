-- "Limit per person" on a ticket type (for example 1 for a free ticket). Additive: one nullable column.
-- Run once in the Neon SQL editor. Safe to run twice.
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "max_per_person" INTEGER;
