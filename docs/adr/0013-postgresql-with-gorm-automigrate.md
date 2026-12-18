# 0013. PostgreSQL only, with the schema migrated by GORM AutoMigrate

Status: accepted, 2026-10-08; recorded 2026-12-18 from CLAUDE.md and `internal/db`. The owner confirms the reasons.

## Context

The bot needs transactions, row locks and CHECK constraints for its guarded writes (ADR 0002, 0004, 0006, 0007), and a schema that a self-hoster gets without running a separate migration tool.

## Decision

PostgreSQL is the only supported database, reached through GORM. At startup `db.Open` runs `AutoMigrate` on the models in `internal/db/db.go`, then applies the table and index descriptions. There are no migration files.

## Alternatives rejected

- SQLite or an embedded database: weaker concurrent writes and no `SELECT … FOR UPDATE`; a cgo driver would also break the static binary.
- Versioned SQL migration files (for example goose): a new dependency and a second source of truth for the schema; not worth it while the schema only grows.

## Consequences

- A new column or table needs no extra step; the bot migrates on start, and a failed migration stops it (ADR 0014).
- `AutoMigrate` never drops or renames: a destructive change is a manual step the owner approves.
- Store SQL has no automated tests (no test opens a database); each changed query is checked by hand ([hand-check-store-sql](../hand-check-store-sql.md)).
- GORM skips zero values in structs, which ADR 0007 works around.
