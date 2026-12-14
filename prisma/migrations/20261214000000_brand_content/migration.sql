-- Additive only: a new table, no changes to existing tables.
-- Apply it yourself on dev and prod before the admin editor is used. The site and app keep working
-- from the built-in default content until this table exists and has rows.
CREATE TABLE IF NOT EXISTS "brand_contents" (
  "id" TEXT NOT NULL,
  "brand_key" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "brand_contents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "brand_contents_brand_key_key" ON "brand_contents"("brand_key");
