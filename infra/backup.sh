#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/adld}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
PGHOST="${PGHOST:-db}"
PGUSER="${PGUSER:-adld}"
PGDATABASE="${PGDATABASE:-adld}"

umask 077
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TEMP_FILE=$(mktemp "$BACKUP_DIR/.adld_XXXXXX")
trap 'rm -f "$TEMP_FILE"' EXIT
OUT_FILE="$BACKUP_DIR/adld_${STAMP}_${TEMP_FILE##*_}.dump"

pg_dump -h "$PGHOST" -U "$PGUSER" -d "$PGDATABASE" --format=custom --no-owner --no-privileges --file="$TEMP_FILE"
pg_restore --list "$TEMP_FILE" >/dev/null
mv "$TEMP_FILE" "$OUT_FILE"
find "$BACKUP_DIR" -name 'adld_*.dump' -mtime +"$RETENTION_DAYS" -delete
find "$BACKUP_DIR" -name 'adld_*.sql.gz' -mtime +"$RETENTION_DAYS" -delete

echo "Backup written: $OUT_FILE"
