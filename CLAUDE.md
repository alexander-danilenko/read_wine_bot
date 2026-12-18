# read_wine_bot

General-purpose Telegram bot for the @read_wine channel. Planned features: giveaways with posted results, and spam detection in the chat; more may follow. Go 1.27, single binary.

The owner reads code well but is not a Go developer. When a change relies on a non-obvious Go idiom, name it in one line in your summary.

## Issue tracker

The private GitHub Project [Read Wine Bot](https://github.com/users/alexander-danilenko/projects/2) (#2, linked to this repo) is the primary tracker. File work as issues in `alexander-danilenko/read_wine_bot` and add them to it: `gh issue create ... --project "Read Wine Bot"`. Statuses: Backlog, Ready, In progress, In review, Done.

Use issue references without being asked:

- Before starting work, find its issue (`gh issue list --search`), or propose one. Check its blockers first: work on an issue whose blockers are still open only after the owner agrees.
- Record every dependency as a native "blocked by" link, never only in prose: `gh api -X POST repos/alexander-danilenko/read_wine_bot/issues/<N>/dependencies/blocked_by -F issue_id=<blocker's id from gh api repos/.../issues/<M> --jq .id>`. When you file several related issues, set the links between them in the same step. When work turns out to depend on something new, file that issue and link it.
- Plans in `docs/plans/` are temporary handoff artifacts for the feature in progress: git ignores them, and they go stale once the feature changes. Never link or name a plan in an issue, comment, commit or PR. Copy what the ticket needs (scope, decisions, acceptance criteria) from the plan into the issue itself.
- Reference the issue in plans (frontmatter or first line), in commit message footers (`Refs #N`, or `Closes #N` on the commit that finishes it), and in PR bodies.
- Move the issue's project status as the work moves: In progress when you start, In review when a review or PR is open, Done when it ships. `gh project item-edit 2 --owner alexander-danilenko --url <issue URL> --field Status --value "In progress"`.

## Commands

| Command | Purpose |
| --- | --- |
| `make setup` | The default goal (plain `make`): prepare a fresh clone. It downloads Go modules, creates `.env` from `.env.example` when missing, installs the Mini App's npm packages, and prints the Go and Node versions required next to the installed ones. Safe to repeat |
| `make nuke` | Delete the npm packages, generated API types, the built Mini App, the bot binary and GoReleaser's `dist/`, and clear Go's build cache (shared by every Go project on the machine, so the next builds compile from scratch); keeps `.env` and Go's module cache. `make setup` starts again from scratch |
| `make -C web -B setup` | Reinstall the Mini App's npm packages from the lockfile. Every make target that needs them installs them on its own when they are missing or the lockfile changed |
| `make run` | Build the Mini App into `internal/webapp/dist`, which the binary embeds, then run the bot (`go run .`) |
| `make release` | Tag the current commit as `v` plus `VERSION` and push the tag, which publishes the release; refuses a version already released |
| `make check` | Every gate: `web-check` (the web gate), tidy, `build` (the Mini App, then the bot), lint, race-detecting tests, `govulncheck`, dead code, `actionlint`. A task is done only when it passes; CI runs the same command |
| `make fmt` | Format with gofumpt and goimports |
| `make -C web check` | The Mini App gate: type-check, strict TypeScript and React lint (`web/eslint.config.js`), Vitest tests, `npm audit`. |
| `go run .` | Run the bot |
| `go build .` | Build the bot binary `./read_wine_bot` |
| `go build ./...` | Compile everything |
| `go test ./...` | Run all tests |
| `golangci-lint run ./...` | Full lint; must report 0 issues |
| `golangci-lint run --fix ./internal/<pkg>/` | Autofix and format one package |
| `go mod tidy` | Sync `go.mod` and `go.sum` after changing imports |
| `markdownlint-cli2 --fix "**/*.md"` | Format all Markdown |
| `actionlint` | Lint `.github/workflows`; every `uses:` and container image runs at its stable major tag (for example `@v7`, `postgres:18`), never a commit SHA or digest, so patch and security releases arrive without a commit |

Tools: `brew install go node golangci-lint markdownlint-cli2 jq actionlint`. `make` runs golangci-lint, govulncheck, deadcode and actionlint at `@latest` through `go run`, so a new release can report a finding in unchanged code: fix it like any other.

Config comes only from environment variables and `.env` files: `make setup` copies `.env.example` to `.env`. `internal/config` reads `.env` in the working directory and in every parent directory up to `/`, then validates the result (Fail fast in [CODING_STANDARDS.md](CODING_STANDARDS.md)). A nearer `.env` overrides the same key from a parent's, a non-empty environment variable overrides every file, and a malformed line in any of them stops the bot.

Lint a package directory, never a single `.go` file: `golangci-lint run file.go` treats the file as its own package and reports false `undefined (typecheck)` errors.

## Layout

Follows go.dev's "Organizing a Go module" for a single command: the main package sits in the repo root. No `cmd/`, no `pkg/`, no empty placeholder directories.

```text
*.go              # main package in the repo root: wiring only (config, logger, DB, bot, shutdown), no business logic
internal/<name>/  # every other package, one responsibility each
web/              # the Mini App (Vite + React + Tailwind CSS); builds into internal/webapp/dist, which the binary embeds; web/CLAUDE.md holds its rules
docs/channel-analytics.md  # ready SQL over the channel audience log
docs/telegram-ux.md        # rules for everything the user sees in Telegram
docs/hand-check-store-sql.md  # how to check a Store query against the local database
docs/schema-challenge.md      # checks every schema or Store change must pass first
docs/adr/         # architecture decisions, one file each: NNNN-<slug>.md; read the ones that touch the area you change
ARCHITECTURE.md   # arc42 overview: building blocks, runtime and deployment diagrams, the ADR log
docs/agents/      # how agent skills use the issue tracker and domain docs
GLOSSARY.md       # domain glossary; use its terms in code, identifiers and docs
CODING_STANDARDS.md  # Go style, fail-fast and SOLID rules that /code-review enforces
```

## Dependencies: standard library first

- Solve it with the standard library first (`net/http`, `encoding/json`, `log/slog`, `context`, `errors`, `slices`, `maps`, `testing`).
- Approved modules (also the depguard allowlist in `.golangci.yml`, so any other import fails the lint): `gorm.io/gorm`, `gorm.io/driver/postgres`, `github.com/go-telegram/bot`, `github.com/danielgtaylor/huma/v2` (the Mini App API and its OpenAPI spec, with the `humago` adapter only). Add nothing else without the owner's approval.
- The Mini App's npm packages are limited the same way: runtime `react`, `react-dom`, `openapi-fetch`, `lucide-react` (icons); build-only `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `openapi-typescript`, `@types/react`, `@types/react-dom`, the test runner `vitest`, and the linter `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `@eslint-react/eslint-plugin`.
- After changing an API operation, run `UPDATE_OPENAPI=1 go test ./internal/webapp/ -run OpenAPI` to rewrite `web/openapi.json`; the test fails while it is out of date.
- To propose a module, state what the standard library lacks, the module's transitive dependency count and its last release date.
- Keep `CGO_ENABLED=0` builds working: the binary is static.
- Tests never open a database, real or embedded: test the code above a store with in-memory fakes of its interfaces.

## Database

- PostgreSQL only, through GORM with `AutoMigrate` from Go structs. The database runs outside this repo; `DATABASE_URL` (`postgres://user:password@host:port/database`) is the only setting the bot needs. For local work, `docker compose up -d db` starts PostgreSQL 18 with the credentials inline in `docker-compose.yml`, which match `DATABASE_URL` in `.env.example`; the image applies them on the first start of an empty volume.
- Backups belong to the hosting infrastructure, not to this repo. Do not add a backup service, script or schedule here.
- Describe every column with a `comment:` in its `gorm` tag, and every table and named index in `descriptions()` in `internal/db/db.go`, so database tools show what each holds. `TestEverythingDescribed` enforces it.
- `AutoMigrate` never drops or renames columns. Ask the owner before any destructive schema change.
- Store Telegram user and chat IDs as `int64`.
- Before writing a GORM model, a `Store` query or anything else that changes the shape of data, run the challenge protocol in [docs/schema-challenge.md](docs/schema-challenge.md).

## Coding standards

[CODING_STANDARDS.md](CODING_STANDARDS.md) holds the Go style, fail-fast and SOLID rules. Read it before writing Go; `/code-review` checks every diff against it.

## Architecture

[ARCHITECTURE.md](ARCHITECTURE.md) (arc42, LEAN), the ADRs in `docs/adr/` and the code always agree. The `arc42-toolkit` plugin, enabled in `.claude/settings.json`, maintains and validates them.

- **Same commit.** A change that makes ARCHITECTURE.md or an ADR wrong updates them in the same commit: a new or removed `internal/` package or import between them, an external interface or Telegram update type, a deployment or release change, a change to a flow in the runtime view, a quality goal or a risk.
- **Decisions.** A new architecturally significant decision gets a new ADR (`docs/adr/NNNN-<slug>.md`, run `/arc42-section-09`) and its row in section 9 of ARCHITECTURE.md, with the decision and the reason in one line each. ADRs are history: never rewrite a past decision. Write a new ADR, and mark the old one `Superseded by NNNN` (or `Amended by NNNN`) in its status line and in the section 9 row.
- **Sections.** Edit a section with its skill (`/arc42-section-NN`) so its checklist runs.
- **Validate every time.** After any change to ARCHITECTURE.md or `docs/adr/`, before committing, run both and fix what they report:
  - `/arc42-review` on the changed sections and the sections they cross-reference.
  - `arc42-lint`. Its script detects only one section per file, so lint a split copy: `d=$(mktemp -d) && awk -v d="$d" '/^## [0-9]+\./{n=$2; sub(/\./,"",n); f=sprintf("%s/%02d.md",d,n)} f{print > f}' ARCHITECTURE.md && python3 -I ~/.claude/plugins/marketplaces/arc42-toolkit/scripts/arc42-lint.py "$d" --lang en --format text --strict`.
- **Deliberate deviations from toolkit conventions**, which the review must not re-flag: diagrams are Mermaid inlined in ARCHITECTURE.md (not C4 PlantUML files in `docs/diagrams/`), and the full ADRs live in `docs/adr/` while section 9 holds their log.

## Telegram UX

Before changing a handler, a button, a command or a text the user sees, read [docs/telegram-ux.md](docs/telegram-ux.md): the rules that keep the chat clean and every button working.

## Gotchas

- Store SQL has no automated tests. After changing a query in a `Store`, run it against the local database with a throwaway program: [docs/hand-check-store-sql.md](docs/hand-check-store-sql.md).
- CI (`.github/workflows/check.yml`) runs `make check` and markdownlint on every push. Hooks (`.claude/hooks/`, loaded when a session starts): after every `.go` edit, `go-lint-fix.sh` formats and autofixes that package and shows remaining findings. Before your turn ends, `go-lint-gate.sh` runs the full lint and blocks the stop until it passes, at most three times in a row before it hands the findings to the owner. Fix the finding; do not work around the hook.
- Write an import and its first use in the same edit. An unused import stops the package compiling, and the per-edit hook cannot autofix a package that does not compile.
- Markdown: one line per paragraph (no hard wrapping) and `-` bullets. `markdownlint-fix.sh` runs `markdownlint-cli2 --fix` on every edited `.md` file.

## Commits

Every commit follows [Conventional Commits 1.0](https://www.conventionalcommits.org/en/v1.0.0/): `<type>(<optional scope>): <imperative summary>`.

- Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `style`, `revert`.
- Scope is the package or area touched, e.g. `feat(giveaway): pick winners at random`.
- Mark a breaking change with `!` after the type or a `BREAKING CHANGE:` footer.
- Never open a pull request without the owner's explicit permission in the current conversation. This includes every skill that ends in a PR: stop after the local commits, report, and ask. A skill's default shipping step is not permission.

## Version

The `VERSION` file at the repo root holds the bot's [semver](https://semver.org) version; `main.go` embeds it with `//go:embed`, so every build reports it, a build from a zip without git included. The startup log (`bot started version=…`) and the `/start` reply show it, so the owner can check which build is deployed.

- `VERSION` names the next release. The first commit after a release that changes what ships bumps it: non-test `.go` files, `go.mod`, `go.sum`, the files `internal/i18n` embeds, anything under `web/`, or the `Dockerfile`. A later commit raises it only when it needs a bigger bump than the one already made. A breaking change (`!`) -> major (`1.4.2` -> `2.0.0`), else `feat` -> minor (`1.1.1` -> `1.2.0`), else patch (`1.1.0` -> `1.1.1`).
- The `version-bump-gate.sh` hook (PreToolUse on Bash) blocks a `git commit` that changes what ships while `VERSION` still names a released tag. Bump, stage `VERSION` and commit again; do not work around the hook.
- The owner releases with `make release` on `master`: it tags the current commit `v` plus `VERSION` and pushes the tag, unless that tag already exists. Claude never runs it (`.claude/settings.json` denies it): when a release is due, ask the owner to run it.
- Tags are immutable: a released tag is never moved or deleted. A bad release is fixed by the next tag.
- A `v*` tag push runs `.github/workflows/release.yml`: the `check` workflow on the tagged commit, a check that the tag is `v` plus `VERSION`, then GoReleaser (`.goreleaser.yaml`) publishes a GitHub Release with the binaries and a changelog grouped by Conventional Commit type. Try the config locally with `goreleaser release --snapshot --clean --skip=publish`.

## Agent skills

The owner drives work with Matt Pocock's engineering skills, one step at a time.

- **Issue tracker:** GitHub issues in `alexander-danilenko/read_wine_bot`, on the Read Wine Bot project (see Issue tracker above). See `docs/agents/issue-tracker.md`.
- **Domain docs:** single-context, `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
- **Apple design:** `.claude/skills/apple-design` is a git submodule of [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill). If the folder is empty, download it first: `git submodule update --init`. Never edit its files; markdownlint skips them.
- **Frontend work must use `apple-design`.** Invoke the skill before any step that touches the Mini App's UI (`web/`): brainstorm, plan, plan review, implementation and code review. Use it to decide and check layout, spacing, controls, navigation, copy and accessibility, and cite its guidance for each UI/UX decision or finding. A review of a `web/` change is incomplete without an apple-design pass.
