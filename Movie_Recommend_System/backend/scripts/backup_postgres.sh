#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the PostgreSQL connection string}"
command -v pg_dump >/dev/null 2>&1 || {
  echo "pg_dump is required; install the PostgreSQL client tools." >&2
  exit 1
}

umask 077
backup_dir="${BACKUP_DIR:-$(pwd)/backups}"
mkdir -p "$backup_dir"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_file="$backup_dir/cinemate-$timestamp.dump"
temporary_file="$backup_file.part"
trap 'rm -f "$temporary_file"' EXIT

pg_dump --format=custom --no-owner --no-acl --dbname="$DATABASE_URL" --file="$temporary_file"
mv "$temporary_file" "$backup_file"
shasum -a 256 "$backup_file" > "$backup_file.sha256"
chmod 600 "$backup_file" "$backup_file.sha256"
trap - EXIT
printf 'Created database backup: %s\n' "$backup_file"
