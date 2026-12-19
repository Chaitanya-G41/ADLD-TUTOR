#!/bin/sh
set -eu
for file in "${MIGRATIONS_DIR:-/migrations}"/*.sql; do
  psql -X --single-transaction -v ON_ERROR_STOP=1 -v migration="$(basename "$file")" -v file="$file" <<'SQL'
SELECT pg_advisory_xact_lock(193234);
CREATE TABLE IF NOT EXISTS adld_migrations (name text primary key, applied_at timestamptz not null default now());
SELECT NOT EXISTS (SELECT FROM adld_migrations WHERE name = :'migration') AS pending \gset
\if :pending
\i :file
INSERT INTO adld_migrations(name) VALUES (:'migration');
\endif
SQL
done
