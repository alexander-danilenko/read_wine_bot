# Mini App (web/)

The Telegram Mini App: Vite, React 19, Tailwind CSS 4 and TypeScript. It builds into `internal/webapp/dist`, which the bot binary embeds. The repo-wide rules still apply: [CODING_STANDARDS.md](../CODING_STANDARDS.md) (section "Mini App") for style, [docs/telegram-ux.md](../docs/telegram-ux.md) for what the user sees, and the root [CLAUDE.md](../CLAUDE.md) for the allowed npm packages, version bumps and commits.

## Layout

```text
src/
  main.tsx, App.tsx   # entry, screen routing, Telegram back button and theme
  screens/            # one file per screen: loads its data, runs its actions, lays out components
  components/         # reusable UI, exported through components/index.ts
    atoms/            # one element with no meaning of its own: Button, Card, Avatar, Pill, Title
    molecules/        # a few atoms that form one piece of meaning: Field, Row, WinnerCard, Pager
    organisms/        # a self-contained part of a screen: Dialog, Confirm, TabBar, ReviewWinner
  hooks/              # logic several components share, exported through hooks/index.ts
  api/                # the generated API client; schema.d.ts is generated, never edited
  locales/            # en.json and uk.json, the same keys in both
  i18n.ts, telegram.ts, theme.ts, time.ts  # plain modules: no React state
```

## Components

- One component per file, named after it (`WinnerCard.tsx` exports `WinnerCard`). Small helpers that belong to it (`winnerName`, `statusTone`) may live in the same file.
- Pick the level by what the component is, not by its size:
  - An atom renders one element and knows nothing of the domain beyond its props.
  - A molecule combines atoms into one thing the user recognizes, such as a winner or a form field.
  - An organism is a part of a screen that works on its own, such as a dialog or one winner under review with its controls.
- A component imports only from levels below its own, or the same level: an atom never imports a molecule.
- Import components from `../components` (the barrel), never from a file inside it. Inside `components/`, import the file directly, so the barrel does not import itself.
- Components take data and callbacks as props and do not call the API. Screens load data, run actions and pass the results down. A component may read context through hooks (`useT`, `useNotify`).
- Move a piece out of a screen into `components/` once a second screen needs it, or when it is a self-contained part worth naming. A piece only one screen uses, with logic tied to it, stays in the screen file.
- Every component starts with a one-line comment that says what it is for and any rule a reader cannot see in the code (why a size, why no border).

## Hooks

- Hooks live in `hooks/`, one per file (`useLoad.ts`), exported through `hooks/index.ts`. A hook only one screen uses may stay in that screen until a second needs it.
- Use the shared hooks instead of repeating their state by hand:
  - `useLoad` loads data for a screen and keeps the last result while it reloads; the loader passed to it must be stable (`useCallback`).
  - `useAction` runs an action on a tap: one at a time, named by a key, so the button that started it shows busy, and keeps the last failure for `ErrorText`. Its `run` resolves to the error, so the screen can react to a code such as `stale`.
  - `usePoll` reloads a screen every few seconds while it waits for the bot, such as a due giveaway waiting for its draw.
  - `useT` translates; `useNotify` shows a toast.
  - `useBackButton` and `useTelegramTheme` connect the app to Telegram.
- A hook holds logic, not markup: it returns data and functions, never JSX.

## Design and accessibility

- Run the `apple-design` skill before any change to what the Mini App shows (root CLAUDE.md), and cite its guidance for each decision.
- Colors come only from the theme tokens in `src/index.css` (`bg-card`, `text-hint`, `text-accent`). Never hard-code a color.
- Touch targets are at least 44 px; buttons are 48 px high. Every icon-only control has an `aria-label`. Status never relies on color alone: pair it with an icon shape or text.
- Text wraps rather than truncates where it is the thing the user reads (names, titles on their own screen).
- Only a control looks like a control: status tags use a soft fill, not a border.

## Tests

- Vitest runs `src/**/*.test.ts` (`npm test`, or `npx vitest` to rerun on every save); `make -C web check` runs them.
- Test logic, not looks: a function whose result type-checks but can still be wrong, such as Kyiv time, paging or the name a winner shows under. How a screen looks stays a check in Telegram.
- Logic a test covers lives in a plain `.ts` file next to the component that uses it (`pagerSlots.ts` beside `Pager.tsx`). It imports no component and no browser global such as `window`, so the test runs in Node without a DOM.
- A test file sits next to the file it tests and is named after it (`pagerSlots.test.ts`). Each test says in its name what it proves.
- Hooks and rendered components are not tested yet: that needs a DOM (jsdom) and Testing Library, which are not on the package list.

## Checks

- `make -C web check` type-checks, lints, runs the tests and audits. `make check` at the root runs it with everything else; a change is done only when that passes.
- After an API change, regenerate `openapi.json` from Go (`UPDATE_OPENAPI=1 go test ./internal/webapp/ -run OpenAPI`); `npm run gen` then rebuilds `src/api/schema.d.ts`.
