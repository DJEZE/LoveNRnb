CREATE TABLE scanner_tokens (
  id                      TEXT PRIMARY KEY,
  token                   TEXT NOT NULL UNIQUE,
  label                   TEXT NOT NULL,
  is_active               BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_admin_user_id TEXT NOT NULL REFERENCES admin_users(id),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
