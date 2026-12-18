# 0012. Telegram updates arrive by long polling, not by webhook

Status: accepted, 2026-10-08; recorded 2026-12-18 from the code. The owner confirms the reasons.

## Context

Telegram delivers updates either by `getUpdates` (the bot asks) or by a webhook (Telegram calls a public HTTPS URL). The bot already has a public HTTPS URL for the Mini App, so both are possible.

## Decision

The bot uses long polling: `b.Start` in `main.go`, with the update types listed in `allowedUpdates`. No webhook is registered.

## Alternatives rejected

- A webhook on the Mini App's domain: it needs a secret token check, a route that must answer fast, and a public URL that receives updates even in local development. Long polling works the same on a laptop and in production.

## Consequences

- Updates wait at Telegram, up to 24 hours, while the bot is down or restarting, and arrive when it starts again.
- Only one instance can run per bot token: a second poller makes Telegram answer 409 Conflict. Horizontal scaling needs a switch to a webhook first.
- One open HTTPS request to Telegram at all times; no inbound traffic for updates.
