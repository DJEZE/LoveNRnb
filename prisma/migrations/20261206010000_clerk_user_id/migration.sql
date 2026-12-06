-- Add clerk_user_id to orders for Clerk authentication linkage
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "clerk_user_id" TEXT;

CREATE INDEX IF NOT EXISTS "orders_clerk_user_id_idx" ON "orders"("clerk_user_id");
