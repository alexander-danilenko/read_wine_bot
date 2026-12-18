# Architecture

The architecture of read_wine_bot in the [arc42](https://arc42.org) structure, at the LEAN depth. It describes the code on `master`. Code, this file and the ADRs in [docs/adr/](docs/adr/) change in the same commit; see "Architecture" in [CLAUDE.md](CLAUDE.md) for the rules and the arc42-toolkit checks.

## 1. Introduction and goals

The bot is the helper of one Telegram channel, its primary channel (@read_wine). It runs giveaways under channel posts and logs the channel's audience for analytics. Admins work in a Telegram Mini App; subscribers only tap the join button under a post. Other channels connect only as giveaway partners, so their subscriptions show in results review. Features and roles: [README.md](README.md).

### Quality goals

| Priority | Quality goal | Q42 | Measure |
| --- | --- | --- | --- |
| 1 | Fair, final draws | `#reliable` | 0 giveaways whose saved winners change because of a failure; a repeated tap or request changes the state at most once; a due giveaway is drawn within 1 minute of its end time (QS-01, QS-02) |
| 2 | Only the right people act | `#secure` | 100% of `/api/` requests without valid launch data under 24 hours old get 401; a change of rights in Telegram applies on the user's next request (QS-03) |
| 3 | Misconfiguration stops the start | `#operable` | Every invalid setting, a missing database and missing channel rights stop the bot before its first update, with an error that names the problem (QS-04) |
| 4 | Cheap to run and to host a copy | `#efficient` | A copy runs as 1 binary or container plus 1 PostgreSQL database, with 4 required settings (QS-05) |

### Stakeholders

| Stakeholder | Expectations |
| --- | --- |
| Owner of @read_wine, who also maintains the bot | Giveaways that run themselves and are fair; a design one person can maintain; docs that match the code |
| Full admins of the primary channel | Create, change and publish giveaways from the Mini App; review winners before publishing |
| Read-only admins of the primary channel | See every giveaway and results review, without the power to change them |
| Partner channel admins | Connect their channel in a few taps; the bot only reads subscriptions there and never posts |
| Subscribers (participants) | Join with one tap; a fair draw; no spam from the bot |
| Self-hosters | Run their own copy for their own channel from a release binary and a `.env` |

## 2. Constraints

| Constraint | Reason |
| --- | --- |
| Telegram is the only user interface | The bot serves a Telegram channel; its users are already there |
| The Mini App needs a public HTTPS URL | Telegram loads Mini Apps on the user's device and requires HTTPS |
| Telegram Bot API limits | Rate limits and API rules (for example, member lists are visible only to admins) are Telegram's, not ours |
| Dependencies need the owner's approval | The owner maintains the bot alone; every module is a long-term cost. Approved list: [CLAUDE.md](CLAUDE.md) |
| The bot runs on the owner's hosting infrastructure; backups belong to it | Organisational: the owner already runs the hosting and its backups |
| Open source (MIT), self-hostable | The README invites other channels to host their own copy |

Design decisions that look like constraints (one primary channel, one binary, PostgreSQL, fail fast) are in section 9.

## 3. Context and scope

### Business context

| Neighbour | Exchanges with the bot |
| --- | --- |
| Full admin | Creates, edits and cancels giveaways; reviews winners; publishes results |
| Read-only admin | Views giveaways and results reviews |
| Partner | Connects a partner channel by adding the bot as an admin |
| Subscriber | Taps the join button under a post; receives a message when they win |
| Primary channel | Carries giveaway posts, join buttons and results; its member list gives each user's role |
| Partner channels | Their member lists show which winners subscribe |

All of them reach the bot through Telegram.

### Technical context

| ID | Interface | Direction | Protocol and data |
| --- | --- | --- | --- |
| IF-01 | Telegram Bot API | bot → Telegram | HTTPS. Long polling (`getUpdates`) for updates ([ADR 0012](docs/adr/0012-long-polling-for-updates.md)); calls to edit buttons, post results, read members and the channel's member count, and send messages |
| IF-02 | Mini App endpoint | Telegram client → bot | HTTPS on `APP_URL`: the embedded Mini App, channel and winner photos, and `/api/` (JSON, OpenAPI in `web/openapi.json`) authenticated by `Authorization: tma <initData>` ([ADR 0009](docs/adr/0009-mini-app-api-trusts-only-initdata.md)) |
| IF-03 | PostgreSQL | bot → database | PostgreSQL protocol on `DATABASE_URL`; the only state the bot keeps ([ADR 0013](docs/adr/0013-postgresql-with-gorm-automigrate.md)) |

The Mini App (`web/`) runs in the Telegram client but is part of this system (section 5).

## 4. Solution strategy

| Quality goal | Approach | Decisions |
| --- | --- | --- |
| `#reliable` | Change the join button first and the row second with a guarded write (`UPDATE … WHERE <expected state>`), so a refused Telegram call changes nothing and a retry is idempotent. The draw reverses the order and saves winners in one transaction before it calls Telegram. CHECK constraints reject invalid states | [0002](docs/adr/0002-save-winners-before-telegram.md), [0004](docs/adr/0004-finished-and-results-pending-are-separate.md), [0006](docs/adr/0006-button-first-then-row.md), [0007](docs/adr/0007-giveaway-states-in-one-table.md) |
| `#secure` | A stateless API: each request carries Telegram's signed launch data, and the role is read from Telegram per request, never cached | [0009](docs/adr/0009-mini-app-api-trusts-only-initdata.md), [0010](docs/adr/0010-one-primary-channel-and-live-roles.md) |
| `#operable` | Check config, translations, database, token and channel rights at startup; exit with a named error | [0014](docs/adr/0014-fail-fast-at-startup.md) |
| `#efficient` | One process and one static binary with the Mini App embedded; PostgreSQL migrated by the bot itself; long polling, so updates need no inbound route | [0011](docs/adr/0011-one-binary-with-embedded-mini-app.md), [0012](docs/adr/0012-long-polling-for-updates.md), [0013](docs/adr/0013-postgresql-with-gorm-automigrate.md) |

Decomposition: one Go package per responsibility under `internal/`, wired only in `main` (section 5).

## 5. Building block view

### Level 1

```mermaid
flowchart TB
    client(["Telegram client"])
    tg(["Telegram Bot API"])

    subgraph bot["read_wine_bot binary"]
        direction TB
        subgraph entry["1 · Entry points: take an update or a request"]
            direction LR
            webapp["webapp<br/>HTTP API + Mini App"]
            main["main<br/>wiring, startup, cron"]
            command["command<br/>/start, menu button"]
        end
        subgraph domain["2 · Domain: rules and data"]
            direction LR
            giveaway["giveaway"]
            channel["channel"]
            user["user"]
        end
        helpers["3 · Shared helpers<br/>db, config, cron, i18n, language, keyboard"]
    end

    pg[("PostgreSQL")]

    client -- "IF-02 HTTPS" --> webapp
    tg <-- "IF-01 updates and calls" --> bot
    bot -- "IF-03" --> pg
    entry --> domain
    entry -.-> helpers
    domain -.-> helpers
```

Read it top to bottom: entry points take a Telegram update or an HTTP request and call the domain, the domain packages hold the rules and the data, and dotted lines mean "uses". Most Telegram calls and every database query come from the domain packages. Updates arrive by long polling, so `main` pulls them from Telegram ([ADR 0012](docs/adr/0012-long-polling-for-updates.md)). The table lists each block; `go list -f '{{.ImportPath}}: {{.Imports}}' ./internal/...` shows the exact imports.

| Building block | Responsibility | Interfaces | Source |
| --- | --- | --- | --- |
| main | Wiring: config, database, bot handlers, Mini App server, cron, startup checks, shutdown | IF-01 | `*.go` in the repo root |
| giveaway | The giveaway domain: setup, join, winner draw, results review, roles, its store | IF-01, IF-03 | `internal/giveaway/` |
| webapp | Mini App HTTP server: embedded static files, `/api/` operations, `initData` auth, channel and winner photos | IF-02 | `internal/webapp/` |
| Mini App | The Mini App (Vite, React, Tailwind): giveaways, the channel dashboard and settings; built into `internal/webapp/dist` and embedded | IF-02 | `web/` |
| channel | Channel audience log (membership events, posts), the dashboard's reads over it, and the channels where the bot is an admin | IF-01, IF-03 | `internal/channel/` |
| user | User profiles and revisions; middleware that records every sender | IF-03 | `internal/user/` |
| command | `/start`, the menu button that opens the Mini App, the command list | IF-01 | `internal/command/` |
| db | Opens PostgreSQL, runs `AutoMigrate`, describes every table and index | IF-03 | `internal/db/` |
| config | Loads and validates `.env` files and environment variables | none | `internal/config/` |
| cron | Runs a function on a fixed interval until the context ends | none | `internal/cron/` |
| i18n | Embedded translations (uk, en) | none | `internal/i18n/` |
| language | Which language the bot speaks to each user | none | `internal/language/` |
| keyboard | Keeps at most one message with buttons in each private chat | IF-01 | `internal/keyboard/` |

## 6. Runtime view

Five scenarios: two happy paths, the draw that carries `#reliable`, an error path for `#secure`, and the startup that carries `#operable`.

### R-1. Create a giveaway, including when Telegram refuses

```mermaid
sequenceDiagram
    actor Admin as Full admin
    participant Web as Mini App
    participant WA as webapp
    participant GA as giveaway
    participant TG as Telegram Bot API
    participant PG as PostgreSQL

    Admin->>Web: Paste a post link, fill the form
    Web->>WA: POST /api/giveaways
    WA->>GA: Create (after R-4 auth)
    GA->>PG: Save a draft
    GA->>TG: Attach the join button to the post
    alt Telegram refuses or the post is gone
        GA->>PG: Delete the draft
        GA-->>Web: Error: bot has no rights / post gone
    else Button attached
        GA->>PG: Publish: guarded write on the draft (ADR 0006)
        GA-->>Web: The giveaway
    end
```

### R-2. Join

```mermaid
sequenceDiagram
    actor Sub as Subscriber
    participant TG as Telegram Bot API
    participant M as main
    participant U as user
    participant GA as giveaway
    participant PG as PostgreSQL

    Sub->>TG: Tap the join button
    M->>TG: getUpdates (long polling)
    TG-->>M: callback_query
    M->>U: Middleware records the profile and a revision if it changed
    U->>PG: Insert or conditional update (ADR 0008)
    M->>GA: JoinHandler
    GA->>PG: Check the end time, insert the participant
    GA->>TG: answerCallbackQuery: joined, already in, or ended
```

### R-3. Winner draw and results review

```mermaid
sequenceDiagram
    participant C as cron
    participant GA as giveaway
    participant PG as PostgreSQL
    participant TG as Telegram Bot API
    actor Admin as Full admin
    participant Web as Mini App

    C->>GA: DrawDue (every minute)
    GA->>PG: Due giveaways, then candidates
    GA->>GA: Shuffle, apply the candidate filter
    alt Filter or database error
        GA->>GA: Save nothing, the next minute draws again (ADR 0005)
    else Winners picked
        GA->>PG: Finish: winners, finished_at, results_pending in one transaction (ADR 0002)
        GA->>TG: Remove the join button
        GA->>TG: Send the creator the winners as tg://user links, a reroll button each
    end
    Note over GA,TG: A crash here leaves the results pending in the Mini App (RISK-04)
    opt Reroll from the chat (ADR 0015)
        Admin->>TG: Tap a winner's reroll button, then confirm
        TG-->>GA: callback_query results:… (through main)
        GA->>PG: Re-read the results; a changed rerolled-out count rerolls nothing
        GA->>PG: Reroll, as the Mini App does (ADR 0004)
        GA->>TG: Edit the message to the current winners
    end
    Admin->>Web: Open the review, reroll if needed
    opt Reroll in the Mini App
        GA->>TG: Send the creator the current winners, in place of the post-draw message
    end
    Web->>GA: Publish (through webapp)
    GA->>PG: ClaimResults, row locked (ADR 0004)
    GA->>TG: Post the results under the channel post
    alt First message fails
        GA->>PG: Give the claim back, the admin can publish again
    end
```

### R-4. An API request: authentication and role

```mermaid
sequenceDiagram
    participant Web as Mini App
    participant WA as webapp
    participant GA as giveaway
    participant TG as Telegram Bot API

    Web->>WA: Request with Authorization: tma initData
    WA->>WA: Verify the HMAC and the launch time (ADR 0009)
    alt Missing, forged, or older than 24 hours
        WA-->>Web: 401, the app asks to reopen it from the bot
    else Valid
        WA->>GA: Operation with the verified user ID
        GA->>TG: getChatMember in the primary channel
        alt Telegram error
            GA-->>Web: Request fails, never downgraded to partner (ADR 0010)
        else Role read
            GA->>GA: Check the role the operation needs
            GA-->>Web: Result, or 403 for a missing role
        end
    end
```

### R-5. Startup

```mermaid
sequenceDiagram
    participant M as main
    participant PG as PostgreSQL
    participant TG as Telegram Bot API

    M->>M: config: validate every setting, report all errors at once
    M->>M: Load the embedded Mini App and translations
    M->>PG: Connect and AutoMigrate (ADR 0013)
    M->>TG: getMe (checks the token)
    M->>TG: Set the menu button, clear commands, request admin rights
    M->>TG: Check Post and Edit rights in the primary channel (ADR 0010)
    alt Any check fails
        M->>M: Exit 1 with a named error (ADR 0014)
    else All pass
        M->>M: Start long polling, the Mini App server and the one-minute cron
    end
```

## 7. Deployment view

```mermaid
architecture-beta
    group host(cloud)[Hosting infrastructure]

    service proxy(internet)[Reverse proxy] in host
    service bot(server)[read_wine_bot container] in host
    service db(database)[PostgreSQL 18 on DATABASE_URL]
    service tg(cloud)[Telegram Bot API]
    service client(internet)[Telegram client and Mini App]

    client:R --> L:proxy
    proxy:R --> L:bot
    bot:B --> T:db
    bot:T --> B:tg
    client:T --> L:tg
```

### Production

| Node | Runs | Notes |
| --- | --- | --- |
| Hosting infrastructure (Docker) | The image built from `Dockerfile`: distroless static, nonroot user, port 8080 | Docker restart policy; stop grace period of 2 minutes, so a draw in progress finishes ([ADR 0002](docs/adr/0002-save-winners-before-telegram.md)) |
| Reverse proxy of the hosting infrastructure | Terminates TLS for `APP_URL`, forwards to the container's port 8080 | The only TLS termination point; the container speaks plain HTTP |
| PostgreSQL 18 | The only state | Wherever `DATABASE_URL` points; outside this repo. Backups belong to the hosting |
| One instance | Exactly one container per bot token | Long polling allows one poller ([ADR 0012](docs/adr/0012-long-polling-for-updates.md)) |

Mapping: every building block in section 5 (main, giveaway, webapp, Mini App, channel, user, command, db, config, cron, i18n, language, keyboard) ships inside the one read_wine_bot binary in the container ([ADR 0011](docs/adr/0011-one-binary-with-embedded-mini-app.md)).

Quality mechanisms: `#reliable` through the stop grace period and the restart policy; `#operable` through the exit on a failed startup check, which Docker shows as a crash loop with the reason in the log; `#efficient` through one container and one database.

### Development

`docker compose up -d db` starts PostgreSQL 18 on `127.0.0.1:5432`; `go run .` runs the bot; Caddy (`Caddyfile`) gives it local HTTPS on `bot-local.readwine.com.ua`.

### Release

The `VERSION` file, which the binary embeds, names the next release; `make release` tags the current commit with it and pushes the tag. The tag push runs the checks on the tagged commit, checks that the tag matches `VERSION`, then GoReleaser builds the binaries and publishes them to a GitHub Release with a changelog since the previous tag; see "Version" in [CLAUDE.md](CLAUDE.md).

## 8. Crosscutting concepts

| Concept | Applies to | Rule |
| --- | --- | --- |
| Security | `webapp`, `giveaway`, `config`, `main` | Every `/api/` request is authenticated by `initData` alone ([ADR 0009](docs/adr/0009-mini-app-api-trusts-only-initdata.md)); each giveaway operation checks the role it needs, read live from Telegram ([ADR 0010](docs/adr/0010-one-primary-channel-and-live-roles.md)); unsigned parameters choose what to show, never who the user is. Errors name a setting, never its value, so the token stays out of logs. The container runs as nonroot on a distroless image |
| Error handling and logging | every package | Packages return errors; only `main` logs them and exits. Logs use `log/slog`. Telegram failures never silently disqualify or downgrade anyone ([ADR 0005](docs/adr/0005-draw-accepted-races.md), [ADR 0010](docs/adr/0010-one-primary-channel-and-live-roles.md)). Rules: [CODING_STANDARDS.md](CODING_STANDARDS.md) |
| Guarded writes | `giveaway`, `user`, `channel` | A write names the state it starts from; 0 rows affected means the state changed. No read-then-write ([ADR 0006](docs/adr/0006-button-first-then-row.md), [ADR 0008](docs/adr/0008-user-revisions-are-full-snapshots.md)) |
| Persistence | `db`, `giveaway`, `user`, `channel` | Every column, table and index is described in the database; [docs/schema-challenge.md](docs/schema-challenge.md) before any change; Telegram IDs are `int64` |
| Configuration | `config`, `main` | Only environment variables and `.env` files, validated at startup ([ADR 0014](docs/adr/0014-fail-fast-at-startup.md)) |
| i18n | `i18n`, `language`, `command`, `giveaway`, `webapp`, Mini App | Ukrainian by default, English per user; one catalog for the bot and the Mini App |
| Telegram UX | `command`, `keyboard`, `giveaway`, Mini App | One message with buttons per chat; every button answers: [docs/telegram-ux.md](docs/telegram-ux.md) |
| Testing | every Go package | No test opens a database; code above a store is tested with in-memory fakes that mirror the constraints |
| Domain language | everywhere | Terms from [GLOSSARY.md](GLOSSARY.md) in code, docs and UI text |

## 9. Architecture decisions

The full records are in [docs/adr/](docs/adr/). A decision is recorded when it is hard to reverse, affects several building blocks or trades one quality goal against another. Past decisions are never rewritten: a new ADR supersedes or amends an old one, and the old one's status says so.

| ADR | Decision | Why | Trade-off | Risks | Status |
| --- | --- | --- | --- | --- | --- |
| [0001](docs/adr/0001-winner-subscriptions-visible-across-channels.md) | Results review shows winner subscriptions across every channel where the bot is an admin | Partners add the bot so their subscriptions count; a per-viewer filter costs a Telegram call per channel | Admins of the primary channel see partners' subscriber data | RISK-07 | Accepted 2026-10-27; amended by 0010 |
| [0002](docs/adr/0002-save-winners-before-telegram.md) | The draw saves winners before it calls Telegram | A failed Telegram call must never lead to a second, different draw | A crash after saving leaves the creator unnotified | RISK-04 | Accepted 2026-10-09 |
| [0003](docs/adr/0003-winner-mark-is-the-only-record-of-a-win.md) | A win is only the participant's winner mark | One record: reroll, publish and the Mini App never disagree | A rerolled-out participant can never win that giveaway again | none | Accepted 2026-10-09 |
| [0004](docs/adr/0004-finished-and-results-pending-are-separate.md) | `finished_at` means winners saved; `results_pending` means not yet posted | Admins check winners by hand before publishing | A publish can be lost or doubled around one Telegram call | RISK-05 | Accepted 2026-10-23 |
| [0005](docs/adr/0005-draw-accepted-races.md) | Two races near the end time stay open | Closing them changes product rules; the windows are a minute and milliseconds | An edit can re-attach a dead button; a last-moment joiner cannot win | RISK-08 | Accepted 2026-10-09 |
| [0006](docs/adr/0006-button-first-then-row.md) | Change the join button first, then the row, with a guarded update | Telegram and the database share no transaction; this order makes a refusal change nothing | A button put on a post must be undone on every write failure | none | Accepted 2026-10-09 |
| [0007](docs/adr/0007-giveaway-states-in-one-table.md) | Draft, published and cancelled giveaways share one table | They share the post's unique index | A query without a scope is a silent bug | none | Accepted 2026-10-09 |
| [0008](docs/adr/0008-user-revisions-are-full-snapshots.md) | User revisions are full snapshots, written by a conditional update | A row reads on its own; the database serializes revision numbers | A new profile field touches several places at once | none | Accepted 2026-10-09 |
| [0009](docs/adr/0009-mini-app-api-trusts-only-initdata.md) | The API trusts only Telegram's signed `initData` | Anyone can call the API; the library check was not constant-time and ignored the launch time | Leaked launch data works for up to 24 hours | none | Accepted 2026-11-02 |
| [0010](docs/adr/0010-one-primary-channel-and-live-roles.md) | One primary channel; roles read live from Telegram | Any channel could run giveaways; a cached role delays a removal of rights | One Telegram call per request; no start without channel rights | RISK-02, RISK-03 | Accepted 2026-11-16 |
| [0011](docs/adr/0011-one-binary-with-embedded-mini-app.md) | One process and one static binary, with the Mini App embedded | One deploy unit that a self-hoster runs with a `.env` | Everything fails and scales together | RISK-01 | Accepted 2026-10-08 |
| [0012](docs/adr/0012-long-polling-for-updates.md) | Updates by long polling, not webhook | No inbound route, works the same locally; Telegram queues updates while the bot is down | Only one instance per token | RISK-01 | Accepted 2026-10-08 |
| [0013](docs/adr/0013-postgresql-with-gorm-automigrate.md) | PostgreSQL only, migrated by GORM `AutoMigrate` | Locks and CHECKs for guarded writes; no separate migration step | No drops or renames; store SQL has no automated tests | RISK-06, DEBT-01 | Accepted 2026-10-08 |
| [0014](docs/adr/0014-fail-fast-at-startup.md) | A misconfigured bot does not start | A problem found at deploy is seen; one found at the first draw loses a giveaway | An outage at startup also stops the bot | RISK-03 | Accepted 2026-10-08 |
| [0015](docs/adr/0015-reroll-from-the-chat.md) | Winners can be rerolled from the post-draw message in the chat | Only a `tg://user` link in a chat message shows whether a winner can be contacted; the reroll belongs next to it | The message catches up with app changes only on the next tap | none | Accepted 2026-12-18 |
| [0016](docs/adr/0016-dashboard-reads-raw-logs.md) | The dashboard computes its numbers live from the raw audience log, with one time index and no rollups | Thousands of rows a year stay in PostgreSQL's cache; rollups add a job, sync rules and stale numbers | Query cost grows with the log; a measured miss of the 300 ms budget reopens it | DEBT-01 | Accepted 2026-12-18 |

ADRs 0011 to 0014 were recorded on 2026-12-18 for decisions made at the start of the project; their reasons are reconstructed from the code and await the owner's confirmation.

## 10. Quality requirements

The quality goals in section 1 are the top priorities. Each has at least one scenario.

| ID | Quality property | Scenario | Environment | Response measure |
| --- | --- | --- | --- | --- |
| QS-01 | `#reliable` | The bot crashes or Telegram fails after a draw picked winners | Normal operation | The saved winners never change; the results stay pending and show in the Mini App |
| QS-02 | `#reliable` | Two admins tap Publish, or one taps it twice | Concurrent requests | The results are posted at most once; the second tap reports the state changed |
| QS-03 | `#secure` | A request reaches `/api/` with forged, missing or 25-hour-old launch data | Public internet | 401 for 100% of such requests; no state changes |
| QS-04 | `#operable` | The bot starts with an invalid setting or without Post and Edit rights in the primary channel | Deploy | Exit code 1 before the first update, with an error naming every invalid setting or the missing right |
| QS-05 | `#efficient` | A self-hoster deploys a new copy | Fresh server with PostgreSQL | 1 binary, 4 required settings, no manual schema step |

## 11. Risks and technical debt

| ID | Risk | Priority | Probability | Impact | Mitigation | Source |
| --- | --- | --- | --- | --- | --- | --- |
| RISK-01 | One instance: a crash or deploy stops every job until the restart | Medium | Medium | Medium | Docker restarts the container; Telegram queues updates; the draw catches up on the next minute | [0011](docs/adr/0011-one-binary-with-embedded-mini-app.md), [0012](docs/adr/0012-long-polling-for-updates.md) |
| RISK-02 | Telegram rate-limits the per-request `getChatMember` | Medium | Low | High | Revisit role caching if rate limits appear in the logs | [0010](docs/adr/0010-one-primary-channel-and-live-roles.md) |
| RISK-03 | A bot removed from the primary channel crash-loops | Medium | Low | High | Intended fail fast; re-add the bot with Post and Edit rights | [0010](docs/adr/0010-one-primary-channel-and-live-roles.md), [0014](docs/adr/0014-fail-fast-at-startup.md) |
| RISK-06 | A destructive schema change is done by hand and goes wrong | Medium | Low | High | The owner approves each one; the hosting keeps backups | [0013](docs/adr/0013-postgresql-with-gorm-automigrate.md) |
| RISK-04 | A crash between saving winners and the review message leaves the creator unnotified | Low | Low | Medium | Results stay pending and show in the Mini App | [0002](docs/adr/0002-save-winners-before-telegram.md) |
| RISK-05 | A publish is lost or doubled around one Telegram call | Low | Low | Medium | The claim is given back when the first message fails; the admin posts the rest by hand | [0004](docs/adr/0004-finished-and-results-pending-are-separate.md) |
| RISK-07 | Admins of the primary channel see which partner channels a winner subscribes to | Low | Medium | Low | Accepted by the owner; partners are told in the README | [0001](docs/adr/0001-winner-subscriptions-visible-across-channels.md) |
| RISK-08 | Races near the end time: a dead button re-attached, or a last-moment joiner who cannot win | Low | Low | Low | Accepted; taps on a dead button answer "ended" | [0005](docs/adr/0005-draw-accepted-races.md) |

| ID | Technical debt | Building blocks | Plan |
| --- | --- | --- | --- |
| DEBT-01 | Store SQL has no automated tests, because no test opens a database | `giveaway`, `user`, `channel` | Each changed query is checked by hand: [docs/hand-check-store-sql.md](docs/hand-check-store-sql.md) |

## 12. Glossary

Domain terms (giveaway, winner draw, results review, primary channel, partner, full admin and others): [GLOSSARY.md](GLOSSARY.md). Technical terms used in this document:

| Term | Meaning here |
| --- | --- |
| ADR | Architecture decision record: one file in `docs/adr/` per significant decision |
| arc42 | The template this document follows; LEAN is its shortest depth |
| AutoMigrate | GORM's schema update at startup: creates tables and adds columns, never drops or renames |
| Hosting infrastructure | The owner's Docker platform that runs the container, its reverse proxy and backups |
| GORM | The Go ORM the stores use to reach PostgreSQL |
| Guarded write | An `UPDATE` whose `WHERE` names the expected current state, so a concurrent change makes it affect 0 rows |
| Huma | The Go library that defines the `/api/` operations and generates their OpenAPI spec |
| `initData` | The launch data Telegram gives the Mini App, signed with a key derived from the bot token |
| Long polling | The bot asks Telegram for updates with `getUpdates`, which waits until one arrives |
| Mini App | The React app (`web/`) that Telegram opens inside the client; the admins' interface |
| Q42 | arc42's quality model; its tags (`#reliable`, `#secure`, …) label the quality goals |
| TLS | The encryption under HTTPS; the reverse proxy terminates it |
