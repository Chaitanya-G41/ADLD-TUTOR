# ADLD Tutor deployment handover

Use a department-controlled Linux host with persistent storage. Reserve a separate staging hostname and Compose project. Host capacity and the public URL still need confirmation from the project lead.

## Staging on a fresh database

1. Configure DNS and inbound TCP ports 80 and 443 for Caddy. Keep PostgreSQL, Redis and the API on the Compose network.
2. Set `SITE_ADDRESS` to the bare hostname, `GOOGLE_CLIENT_ID` to the college-approved OAuth client, `ADMIN_EMAILS` to the authorized bootstrap addresses, and `POSTGRES_PASSWORD` to a random URL-safe secret. Register the exact HTTPS origin with Google. Keep environment files outside the checkout with owner-only permissions.
3. Run `docker compose -p adld-staging -f compose.production.yml config --quiet`, then `docker compose -p adld-staging -f compose.production.yml up --build -d`. The migration service applies the raw SQL files in order and records each successful transaction. For an existing database, rehearse migration on a restored copy before upgrading.
4. Check service health and migration exit status with `docker compose -p adld-staging -f compose.production.yml ps -a`. Visit the HTTPS readiness endpoint and test sign-in, consent, TOTP, Learn, a reviewed question and a verified reply using dedicated staging identities.
5. Keep TLS data and uploaded materials on persistent volumes. Use independent databases, volumes, origins and credentials for staging and production. The retrieval-only tutor can use faculty-verified FAQ entries.

## Backup and restore

On the backup runner, provide PostgreSQL 16 client tools, a private connection, `PGHOST`, `PGUSER`, `PGDATABASE`, a protected password file and `BACKUP_DIR`. Schedule `sh infra/backup.sh` nightly using the host scheduler. A successful job publishes a custom-format archive. Monitor its exit code and copy the archive to a separate college-controlled storage location. Retention defaults to 30 days and can be set with `RETENTION_DAYS`.

Restore into a fresh empty database on a server with pgvector installed using `pg_restore --exit-on-error --no-owner --no-privileges -d "$RESTORE_DATABASE" "$ARCHIVE"`. Point a separate staging API at it and verify a known record. The SQL archive covers database state only. Coordinate a snapshot of the materials volume with the database backup during a write pause and verify an uploaded file after recovery. Record the last successful off-host restore before releasing to students.

## Outstanding release evidence

The local Compose configuration renders, and PostgreSQL applied five SQL migrations twice with five ledger entries. A separate database archive restored a known row and a failed dump left no partial archive. Live TLS, the container build, off-host restore, Workspace approval, end-to-end role workflows and target-host capacity still require staging evidence. Use the graded course only after the responsible faculty have reviewed the content and the release owner has accepted the results.
