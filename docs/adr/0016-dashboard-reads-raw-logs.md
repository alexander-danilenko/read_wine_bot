# 0016. The dashboard reads the raw audience log live, with no rollups

Status: accepted, 2026-12-18. Issue #61.

## Context

The Mini App's Dashboard tab shows the primary channel's numbers that Telegram's own statistics do not: joins and leaves over a period, ad link retention, subscribers from giveaways, how long subscriptions last, and posts followed by unsubscribes. The audience log (`channel_member_events`, `channel_posts`) and the giveaway tables hold everything needed. The channel produces thousands of membership events a year, so every dashboard query reads at most tens of thousands of rows, which PostgreSQL keeps in its memory cache. Precomputed rollups were the alternative for speed.

## Decision

Every dashboard number is computed when the dashboard is opened, by SQL over the raw tables, scoped to the chosen period. One composite index on `channel_member_events (chat_id, happened_at)` serves the period filters. Chart buckets are counted in SQL with the three-argument `date_trunc` in Kyiv time; the bucket list itself is computed in Go, so it is unit-tested without a database. The dashboard's database queries together must stay under 300 ms; only a measured miss reopens this decision.

## Alternatives rejected

- A daily rollup table filled by a job: a refresh job to run and monitor, numbers that lag until it runs, and one more table to keep in step with the log.
- Materialized views refreshed by the bot's cron: no hand-written sync, but stale between refreshes, and each refresh recomputes everything.

## Consequences

- Numbers are always current, and there is no job, sync rule or extra table.
- Query cost grows with the log. At the hand-checked size every period loads in a few milliseconds; a channel with millions of events would need this decision revisited.
- The queries are store SQL without automated tests (DEBT-01); they are hand-checked against seeded data per `docs/hand-check-store-sql.md`.
