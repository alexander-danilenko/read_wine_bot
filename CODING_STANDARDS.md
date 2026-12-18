# Coding standards

The rules `/code-review` checks every diff against. `.golangci.yml` enforces what a linter can; these are the rest.

## Tests

- Standard `testing` package only: table-driven, hand-written fakes, no testify or mock generators.

## Style

The linter is the style guide: `.golangci.yml` enables every linter except a short list, each disabled with a reason.

- Fix findings. Never weaken `.golangci.yml` to get a pass.
- `//nolint` only for a confirmed false positive, naming the linter and the reason: `//nolint:gosec // G404: not security-sensitive`.
- Log with `log/slog` and key-value attributes.
- Wrap errors with context: `fmt.Errorf("open db: %w", err)`. Declare sentinel errors as package variables and compare with `errors.Is`. No `panic` outside `main`.
- `context.Context` is the first parameter of every function that does I/O. Never store it in a struct.
- Package names are short, lowercase and singular, and name what the package provides. Never `util`, `common`, `helpers` or `models`.

## Fail fast

A misconfigured bot must not start. Validate first: `main` checks everything it can before the bot handles its first update, and exits with an error that names the problem.

- `internal/config` validates every setting as it loads: required values present, formats and ranges correct. It reports all invalid settings in one error with `errors.Join`, so one run shows every problem.
- Check each external dependency at startup, not on first use: ping the database, call Telegram `getMe` with the token.
- No silent defaults for required settings. A setting gets a default only when that default is safe in production.
- Errors name the setting, never its value, so the bot token stays out of the logs.
- Packages return errors; only `main` logs them with `slog.Error` and calls `os.Exit(1)`.

## Store SQL

- In GORM raw SQL with named arguments, write a cast as `CAST(@name AS type)`, never `@name::type`. GORM's named-argument parser does not recognize `@name` directly followed by `::`, so PostgreSQL receives a bare `name` and fails with `column "name" does not exist`. Cast any argument used in arithmetic, such as `CAST(@now AS timestamptz) - interval '30 days'`: without the cast PostgreSQL infers the parameter's type from the other operand and the comparison fails.

## SOLID, the Go way

- **Single responsibility:** one package, one reason to change. Telegram handlers translate updates into calls to domain code; they hold no giveaway rules and no queries.
- **Open/closed:** extend with new types and composition, not with boolean flags on existing functions.
- **Liskov substitution:** every implementation of an interface honours the same contract for errors, nil values and context cancellation.
- **Interface segregation:** interfaces hold only the methods their user calls (`interfacebloat` caps them at 5) and are declared in the package that uses them, not the one that implements them.
- **Dependency inversion:** constructors take dependencies as parameters (`NewService(store Store, log *slog.Logger)`). Accept interfaces, return concrete types. Wiring happens only in the root `main` package.
- Do not create an interface for a single implementation unless a test needs a fake.

## Mini App (web/)

- Tailwind CSS utility classes and the components in `web/src/components/`; [web/CLAUDE.md](web/CLAUDE.md) holds the Mini App's layout, component and hook rules. Colors come only from the theme tokens in `web/src/index.css` (`bg-page`, `text-hint`, `bg-accent` and so on), which `web/src/theme.ts` sets from Telegram's theme and raises to WCAG AA contrast; never hard-code a color. No UI library, router or state library; the npm packages allowed are listed in CLAUDE.md.
- Mobile first: one column, full-width primary buttons, touch targets of at least 48 px, inputs with the right `type` and `inputMode`.
- Accessible: every input has a label, icon-only controls have an `aria-label`, dialogs are labelled by their title.
- Every text comes from `web/src/locales/{en,uk}.json`; both files have the same keys. API errors show the text for their `code`, next to the form field named in `field`.
- `web/eslint.config.js` is the TypeScript style guide: typescript-eslint `strictTypeChecked` and `stylisticTypeChecked`, the React and hooks rules, and house rules: no `as` but `as const` (narrow, use `satisfies` or a type guard), no non-null `!`, no `enum`, `import type`, exhaustive `switch`, explicit types on exported functions, strict boolean conditions. Fix findings; an `eslint-disable` names the rule and gives the reason after `--`.
- The API client is generated from `web/openapi.json` (`npm run gen`); never write request or response types by hand.
- End times are Kyiv wall-clock strings (`YYYY-MM-DDTHH:MM`) everywhere; never convert them with the phone's time zone.
