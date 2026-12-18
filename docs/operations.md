# Production operations

## Database backup and restore

The Render Blueprint currently declares the free Postgres plan. It is intended for evaluation, not durable production data. It expires after a limited period and does not include managed backups. The repository cannot configure an off-site destination without credentials and a retention policy.

Create a local encrypted-storage-ready dump from a machine that can reach the database:

```bash
cd Movie_Recommend_System/backend
# Load DATABASE_URL from your secret manager into this shell, then run:
./scripts/backup_postgres.sh
```

The script writes a permission-restricted custom-format dump and SHA-256 checksum under `backend/backups/` (or `BACKUP_DIR`). Copy the result to an approved encrypted off-site location and verify the checksum there. Do not commit dumps or put production connection strings in shell history; prefer exporting `DATABASE_URL` from a secret manager.

Before relying on a backup, restore it into a separate staging database and inspect it:

```bash
createdb cinemate_restore_check
pg_restore --no-owner --no-acl --dbname=cinemate_restore_check /path/to/cinemate-backup.dump
```

This is a manual recovery procedure, not a scheduled off-site backup service. Production launch still requires durable database hosting, a scheduled backup job, retention, monitoring, and a successful restore drill.

## Render rate-limit store

The Blueprint adds a free Redis-compatible Key Value service for shared rate-limit counters. Sync the Blueprint in Render before deploying the app change so `REDIS_URL` is available to the web service. Its free storage is ephemeral; that is acceptable for temporary rate counters, but it must not hold application data. Production returns `503` for protected routes if the shared limiter is unavailable.

## Account recovery

The app does not yet offer password reset. Configure an email provider and sender domain before adding reset links. Reset tokens should be single-use, stored only as hashes, short-lived, and delivered without disclosing whether an account exists.
