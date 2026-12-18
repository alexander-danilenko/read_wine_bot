# Plain `make` runs `setup`, which prepares a fresh clone.
# `make check` is the one gate: the agent, a git hook and CI all run it.
# The tools run at @latest: a new release can add a lint finding to unchanged code. Fix it like any other.
GOLANGCI_LINT ?= go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest

.DEFAULT_GOAL := setup
.PHONY: setup run nuke release check tidy build lint test vuln deadcode actionlint fmt

# Prepare a fresh clone: Go modules, .env, the Mini App's npm packages. Safe to repeat.
setup:
	@command -v go >/dev/null || { echo "Go is not installed: see https://go.dev/dl"; exit 1; }
	@command -v node >/dev/null || { echo "Node is not installed: run nvm install in web/"; exit 1; }
	@echo "Go:   requires $$(awk '/^go /{print $$2}' go.mod) (go.mod), found $$(go env GOVERSION | sed 's/^go//')"
	@echo "Node: requires $$(cat web/.nvmrc) (web/.nvmrc), found $$(node --version | sed 's/^v//')"
	go mod download
	@if [ ! -f .env ]; then cp .env.example .env && echo "Created .env from .env.example: fill in your values"; fi
	$(MAKE) web-setup

# Build the Mini App, then run the bot with the settings in .env.
run: web-build
	go run .

# Delete what setup installed and every build. Keeps .env and Go's module cache, but clears Go's build
# cache, which every Go project on the machine shares: each one compiles from scratch next.
nuke: web-nuke
	rm -rf read_wine_bot bot dist
	go clean -cache

# Tag the current commit as v<VERSION> and push the tag, which runs the release workflow.
release:
	@v="v$$(tr -d '[:space:]' < VERSION)"; \
	if git ls-remote --exit-code --tags origin "$$v" >/dev/null; then echo "$$v is already released: bump VERSION first"; exit 1; fi; \
	git tag "$$v" && git push origin "$$v"

# web-<target> runs <target> in web/Makefile: web-check, web-build, web-setup, web-nuke.
web-%:
	$(MAKE) -C web $*

# Every gate; a task is done only when this passes.
check: web-check tidy build lint test vuln deadcode actionlint

tidy:
	go mod tidy -diff
	go mod verify

# The Mini App first: the bot embeds it.
build: web-build
	go build ./...

lint:
	$(GOLANGCI_LINT) run ./...

# The race detector finds data races; shuffle finds tests that depend on order.
test:
	go test -race -shuffle=on ./...

vuln:
	go run golang.org/x/vuln/cmd/govulncheck@latest ./...

# Functions nothing calls: delete them rather than keep them "for later".
deadcode:
	@out="$$(go run golang.org/x/tools/cmd/deadcode@latest -test ./...)"; if [ -n "$$out" ]; then echo "unreachable functions:"; echo "$$out"; exit 1; fi

actionlint:
	go run github.com/rhysd/actionlint/cmd/actionlint@latest

fmt:
	$(GOLANGCI_LINT) fmt ./...
