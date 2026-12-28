-- Door staff are assigned to one event each. Additive only: one new empty column on admin_users.
-- Run once in the Neon SQL editor BEFORE this version of the website goes live. Safe to run twice.
-- Admins keep event_id empty and see every event. Door staff with it empty see no events until assigned.
ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "event_id" TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_users_event_id_fkey') THEN
    ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_event_id_fkey"
      FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
