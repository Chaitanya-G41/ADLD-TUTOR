#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/adld}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
PGHOST="${PGHOST:-db}"
PGUSER="${PGUSER:-adld}"
PGDATABASE="${PGDATABASE:-adld}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="$BACKUP_DIR/adld_${STAMP}.sql.gz"

pg_dump -h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" --no-owner --no-privileges | gzip -9 > "$OUT_FILE"
find "$BACKUP_DIR" -name 'adld_*.sql.gz' -mtime +"$RETENTION_DAYS" -delete

echo "Backup written: $OUT_FILE"
