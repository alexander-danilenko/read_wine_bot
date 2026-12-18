# 0014. A misconfigured bot does not start

Status: accepted, 2026-10-08; recorded 2026-12-18 from CODING_STANDARDS.md and `main.go`. The owner confirms the reasons.

## Context

The bot runs unattended. A problem found on first use, such as the first giveaway's draw, can lose a giveaway; a problem found at deploy is seen by the person who deploys.

## Decision

`main` checks everything before it handles the first update, and exits with an error that names the problem: every setting (`internal/config`, all errors at once), the embedded Mini App and translations, the database connection and migration, the bot token (`getMe`), and the bot's rights in the primary channel (ADR 0010). Rules: [CODING_STANDARDS.md](../../CODING_STANDARDS.md), "Fail fast".

## Alternatives rejected

- Start anyway and report the problem in the Mini App: the bot looks healthy while giveaways fail.

## Consequences

- A bad deploy shows at once, as a crash loop with the reason in the log.
- A Telegram or database outage at startup also stops the bot; Docker's restart policy retries it.
- Removing the bot from the primary channel takes it down at the next restart.
