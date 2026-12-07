-- Additive ticket-access tables. Apply by hand. The production build does not run migrations.
-- Existing order public numbers are left unchanged.

CREATE TABLE IF NOT EXISTS "ticket_access_codes" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "code_salt" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_access_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_access_codes_token_hash_key" ON "ticket_access_codes" ("token_hash");
CREATE INDEX IF NOT EXISTS "ticket_access_codes_email_created_at_idx" ON "ticket_access_codes" ("email", "created_at");

CREATE TABLE IF NOT EXISTS "ticket_access_sessions" (
  "id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_access_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_access_sessions_token_hash_key" ON "ticket_access_sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "ticket_access_sessions_email_idx" ON "ticket_access_sessions" ("email");

CREATE TABLE IF NOT EXISTS "ticket_access_audits" (
  "id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "email_hash" TEXT,
  "ip_hash" TEXT,
  "outcome" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_access_audits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ticket_access_audits_action_created_at_idx" ON "ticket_access_audits" ("action", "created_at");

CREATE TABLE IF NOT EXISTS "ticket_transfers" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "from_email" TEXT NOT NULL,
  "to_email" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "code_salt" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "previous_token_version" INTEGER,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_transfers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ticket_transfers_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_transfers_token_hash_key" ON "ticket_transfers" ("token_hash");
CREATE INDEX IF NOT EXISTS "ticket_transfers_ticket_id_status_idx" ON "ticket_transfers" ("ticket_id", "status");
CREATE INDEX IF NOT EXISTS "ticket_transfers_to_email_idx" ON "ticket_transfers" ("to_email");

CREATE TABLE IF NOT EXISTS "ticket_transfer_logs" (
  "id" TEXT NOT NULL,
  "transfer_id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "from_email" TEXT NOT NULL,
  "to_email" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_transfer_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ticket_transfer_logs_transfer_id_idx" ON "ticket_transfer_logs" ("transfer_id");
CREATE INDEX IF NOT EXISTS "ticket_transfer_logs_ticket_id_idx" ON "ticket_transfer_logs" ("ticket_id");

CREATE INDEX IF NOT EXISTS "tickets_owner_email_idx" ON "tickets" ("owner_email");
