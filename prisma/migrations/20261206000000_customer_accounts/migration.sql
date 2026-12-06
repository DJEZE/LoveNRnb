-- Customer accounts, sessions, email verification and password reset

CREATE TABLE "customers" (
  "id"                TEXT NOT NULL PRIMARY KEY,
  "email"             TEXT NOT NULL UNIQUE,
  "password_hash"     TEXT,
  "google_id"         TEXT UNIQUE,
  "name"              TEXT NOT NULL,
  "phone"             TEXT,
  "birthday"          DATE,
  "city"              TEXT,
  "email_verified"    BOOLEAN NOT NULL DEFAULT false,
  "stripe_customer_id" TEXT UNIQUE,
  "marketing_email"   BOOLEAN NOT NULL DEFAULT true,
  "marketing_sms"     BOOLEAN NOT NULL DEFAULT true,
  "created_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "customer_sessions" (
  "id"          TEXT NOT NULL PRIMARY KEY,
  "token"       TEXT NOT NULL UNIQUE,
  "customer_id" TEXT NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE,
  "expires_at"  TIMESTAMPTZ NOT NULL,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "customer_sessions_token_idx" ON "customer_sessions"("token");
CREATE INDEX "customer_sessions_customer_id_idx" ON "customer_sessions"("customer_id");

CREATE TABLE "email_verify_tokens" (
  "id"          TEXT NOT NULL PRIMARY KEY,
  "token"       TEXT NOT NULL UNIQUE,
  "customer_id" TEXT NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE,
  "expires_at"  TIMESTAMPTZ NOT NULL,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "email_verify_tokens_customer_id_idx" ON "email_verify_tokens"("customer_id");

CREATE TABLE "password_reset_tokens" (
  "id"          TEXT NOT NULL PRIMARY KEY,
  "token"       TEXT NOT NULL UNIQUE,
  "customer_id" TEXT NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE,
  "expires_at"  TIMESTAMPTZ NOT NULL,
  "used_at"     TIMESTAMPTZ,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "password_reset_tokens_customer_id_idx" ON "password_reset_tokens"("customer_id");

-- Link orders to customer accounts (optional, for accounts created after purchase)
ALTER TABLE "orders" ADD COLUMN "customer_id" TEXT REFERENCES "customers"("id");

CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- UTM tracking on orders
ALTER TABLE "orders" ADD COLUMN "utm_source"   TEXT;
ALTER TABLE "orders" ADD COLUMN "utm_medium"   TEXT;
ALTER TABLE "orders" ADD COLUMN "utm_campaign" TEXT;
