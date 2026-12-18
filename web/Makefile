# The Mini App's gate. `make check` runs every check; a web change is done only when it passes.
# Run from web/, or from the repo root as `make web-<target>`.
# npm ci rewrites this file on every install and nothing else touches it. The node_modules folder
# itself is no marker: its time changes whenever a tool (vite's cache) adds an entry.
DEPS := node_modules/.package-lock.json

.PHONY: setup nuke check build

setup: $(DEPS)

# Keeps dist/.gitkeep.
nuke:
	rm -rf node_modules src/api/schema.d.ts
	find ../internal/webapp/dist -mindepth 1 ! -name .gitkeep -delete

# File targets: make runs each recipe only when the file is missing or older than a prerequisite.
# Force a reinstall with `make -B setup`.
$(DEPS): package-lock.json
	npm ci --ignore-scripts

src/api/schema.d.ts: openapi.json $(DEPS)
	npm run gen

# npm audit fails on any known vulnerability, dev tools included: they run on this machine.
check: src/api/schema.d.ts
	npx --no-install tsc --noEmit
	npx --no-install eslint --max-warnings=0 .
	npx --no-install vitest run
	npm audit

# Only the bundle: check already type-checks and lints. The Dockerfile and GoReleaser use
# `npm run build`, which runs every step on its own.
build: $(DEPS)
	npx --no-install vite build
	touch ../internal/webapp/dist/.gitkeep
