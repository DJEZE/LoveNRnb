-- "Show automatically at the release time" on a ticket type. Additive: one column, off for every ticket.
-- Run once in the Neon SQL editor. Safe to run twice.
ALTER TABLE "ticket_types" ADD COLUMN IF NOT EXISTS "auto_release" BOOLEAN NOT NULL DEFAULT false;
