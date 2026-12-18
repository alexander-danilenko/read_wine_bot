#!/usr/bin/env bash
# PreToolUse hook on Bash: blocks a `git commit` that changes what ships while VERSION still names a
# released tag (exit 2, reason shown to Claude). So the first shipped commit after a release bumps
# VERSION, and later ones leave it unless they need a bigger bump. See "Version" in CLAUDE.md.
set -euo pipefail

input="$(cat)"
# Runs before every Bash call, and most are not commits: leave before starting any program.
[[ $input == *commit* ]] || exit 0

# shellcheck source-path=SCRIPTDIR source=lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_tools jq rg >&2 || exit 0

command="$(jq -r '.tool_input.command // empty' <<<"$input")"
rg -q '\bgit\b[^;&|]*\bcommit\b' <<<"$command" || exit 0

cwd="$(jq -r '.cwd // empty' <<<"$input")"
git=(git -C "${cwd:-$PROJECT_DIR}")
"${git[@]}" rev-parse -q --verify HEAD:VERSION >/dev/null 2>&1 || exit 0

# -a stages tracked files at commit time, so read the working tree instead of the index.
if rg -q '\scommit\b.*\s(-[a-zA-Z]*a[a-zA-Z]*|--all)\b' <<<"$command"; then
	files="$("${git[@]}" diff HEAD --name-only)"
	version="$(cat "$("${git[@]}" rev-parse --show-toplevel)/VERSION")"
else
	files="$("${git[@]}" diff --cached --name-only)"
	version="$("${git[@]}" show :VERSION)"
fi
version="$(tr -d '[:space:]' <<<"$version")"

# Not released yet: VERSION is already ahead of the last release.
"${git[@]}" rev-parse -q --verify "refs/tags/v$version" >/dev/null || exit 0

# What ships: non-test Go files, go.mod, go.sum, the files internal/i18n embeds, the Mini App
# under web/ (embedded at build time) and the Dockerfile.
shipped="$(rg -v '_test\.go$' <<<"$files" | rg '(\.go$|^go\.(mod|sum)$|^Dockerfile$|^internal/i18n/(schema|locales/[^/]+)\.json$|^web/)' || true)"
[[ -n $shipped ]] || exit 0

echo "This commit changes the bot, but VERSION is still $version, which is already released as v$version. Bump VERSION per \"Version\" in CLAUDE.md, stage it in a separate Bash call (this hook reads the index before your command runs), then commit again." >&2
exit 2
