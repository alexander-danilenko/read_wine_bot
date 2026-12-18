# 0011. One process and one static binary, with the Mini App embedded

Status: accepted, 2026-10-08; recorded 2026-12-18 from the code and README. The owner confirms the reasons.

## Context

The bot serves one primary channel, and anyone who wants the same helper hosts their own copy (README, "Self-hosting"). It has three jobs: answer Telegram updates, serve the Mini App and its API, and draw winners every minute. They share the same database and the same giveaway rules.

## Decision

One Go process runs all three jobs, started from `main` and stopped by one shared context. The Mini App is built into `internal/webapp/dist` and embedded with `go:embed`, so the release is one static binary (`CGO_ENABLED=0`) plus PostgreSQL.

## Alternatives rejected

- Separate services for the bot, the API and the draw: three deploy units and a network contract between them, for one channel's load.
- Hosting the Mini App apart from the API (a CDN or a second container): a second deploy that must match the API version, and CORS between two origins.

## Consequences

- A self-hoster runs one file next to a `.env`; the version in the binary is the version of every part.
- Everything scales together, and only as one instance (see ADR 0012).
- A crash in any job stops all of them; Docker restarts the container.
- Changing the Mini App needs a new bot release.
