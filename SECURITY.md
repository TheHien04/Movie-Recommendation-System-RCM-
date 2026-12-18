# Security Policy

## Supported Versions
| Version | Supported |
|---------|-----------|
| main    | yes       |

## Reporting a Vulnerability
Email the maintainers or open a private security advisory on GitHub. Do not disclose critical issues publicly before a fix is available.

## Exposed credential remediation
An earlier commit contained a TMDB credential in the archived legacy frontend. The credential has been removed from the current source, but it remains in Git history and must be treated as compromised. Revoke it in the TMDB account and issue a replacement only through the hosting provider's server-side environment. Removing a credential from a later commit does not invalidate it or erase historical copies.

## Security Controls
- JWT authentication with expiry (`JWT_EXPIRY_HOURS`); same-origin browser sessions use `HttpOnly`, `SameSite=Lax` cookies
- Cross-origin static mirror keeps its bearer token in tab-scoped `sessionStorage`; production cookies require HTTPS
- Cookie-authenticated write requests validate the browser `Origin`
- Password policy: min 8 chars, at least one letter and one number
- API keys stored as SHA-256 hashes (plaintext shown once at creation)
- Admin endpoints require `X-Admin-Key` (`ADMIN_API_KEY`); admin UI keeps key in memory only
- Redis-backed shared rate limiting on auth, `/recommend`, `/api/rag/chat`, B2B, and TMDB proxy; production fails closed when Redis is unavailable
- Production proxy IP handling trusts one configured reverse-proxy hop and does not read client-supplied forwarding headers directly
- Failed login audit logging (`security.audit` logger)
- TMDB proxy allowlist for endpoint prefixes
- CORS restricted via `CORS_ORIGINS` (wildcard CORS disabled in production)
- Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security` (prod), `Content-Security-Policy` (SPA)

## Production Checklist
- [x] Set strong `SECRET_KEY` and `ADMIN_API_KEY` (Render `generateValue` or manual)
- [x] Configure `CORS_ORIGINS` to your frontend domains only
- [x] Use versioned Alembic migrations for production schema changes; existing tables are baselined without dropping user data
- [ ] Sync the Render Blueprint to provision the Redis-compatible Key Value service and `REDIS_URL`
- [ ] Move the database to a durable managed plan and configure scheduled off-site backups before production launch
- [ ] Configure an email provider before enabling account recovery
- [ ] Enable `SENTRY_DSN` for error tracking
- [ ] Never commit `.env` or `cinemate.db`
- [ ] Rotate API keys periodically

The current Render Blueprint still uses the free Postgres plan. That plan is temporary and does not provide backups; rate-limit Key Value is also ephemeral. See [operations and backup steps](docs/operations.md). No paid services or external storage have been provisioned by this repository change.
