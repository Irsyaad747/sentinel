# Sentinel

Sentinel is a defensive security monitoring application for collecting and investigating events from systems that the operator owns or is explicitly authorized to monitor.

## Stack

- Rust with Laravel Rust 0.2
- PostgreSQL (permanent database choice)
- React, TypeScript, Inertia, and Tailwind CSS
- Laravel Rust queues (configured; event-processing workflow is planned)

## Current implementation

- Login/logout and server-side Administrator/Security Analyst authorization.
- Registered sources with hashed, revocable, one-time-displayed API tokens.
- `POST /api/v1/events` ingestion with validation, token checks, rate limiting, payload limits, and per-source deduplication.
- PostgreSQL-backed Event Explorer with search, severity/source/type/date filters, sorting, pagination, and event payload details.
- Authenticated `GET /events/{id}` serves payload details on demand instead of shipping raw payloads in every list response.
- Source listing and source health summary.

Detection rules, persisted alerts, incidents, audit history, and full dashboard aggregation are not yet implemented. See [SENTINEL_PROJECT.md](SENTINEL_PROJECT.md) for architecture, security decisions, and the development checklist.

## Development

Configure `DATABASE_URL` for a PostgreSQL database and set `DB_CONNECTION=postgres`. Never commit `.env` or real credentials. The checked-in `.env.example` is the safe configuration template.

```powershell
cargo run
npm run dev
```

## Verification

```powershell
cargo fmt --all -- --check
cargo check
cargo test
npm run types:check
npm run check
npm run build
```

The tests require the PostgreSQL test database configured by the project. Do not point test commands at production data.
