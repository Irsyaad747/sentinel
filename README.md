# Sentinel

Sentinel is a defensive security monitoring platform for collecting events from explicitly authorized systems, detecting suspicious activity with explainable rules, and supporting SOC investigation workflows.

## Technology

- Laravel for Rust 0.2, Rust, Inertia.js, React, TypeScript, Tailwind CSS
- PostgreSQL (the project's permanent database)
- Laravel Rust queue for asynchronous event processing

## Current implementation status

- Authenticated application with administrator/analyst authorization policies.
- Authorized source registration and hashed, revocable source API tokens.
- `POST /api/v1/events` ingestion with validation, rate limiting, deduplication, and PostgreSQL persistence.
- Event Explorer backed by persisted event data, with filtering, pagination, sorting, export, and event details.
- Deterministic queued detection rules and PostgreSQL-backed alert triage are implemented; isolated-PostgreSQL integration verification remains.
- Incident records, alert associations, analyst assignment, status workflow, investigation notes, and timeline persistence are implemented; isolated-PostgreSQL verification remains.
- Persistent audit history now records authentication, source/token, rule, alert, and incident actions; isolated-PostgreSQL verification and future administration coverage remain.
- Overview cards, trends, severity/category breakdowns, recent activity, and source health now use PostgreSQL; database-backed verification and query profiling remain.
- Administrator account listing, creation, role/status updates/password reset, audited self-service profile/password changes, and persistent workspace/retention preferences are implemented in code. Global timezone application, automated retention cleanup, and persistent security/notification controls remain unfinished.

This is an active portfolio project, not a production-certified security product. Use synthetic telemetry and only monitor systems you own or are authorized to assess.

## Development

Configure PostgreSQL and the application's environment before running migrations or tests. Never point tests at a shared or production database.

```powershell
cargo fmt --all -- --check
cargo check --tests
cargo test
npm run types:check
npm run check
npm run build
```

Database-backed tests require an isolated PostgreSQL test database. Do not run destructive migrations against a shared database.

See [SENTINEL_PROJECT.md](SENTINEL_PROJECT.md) for architecture, security decisions, known limitations, and the implementation checklist.
