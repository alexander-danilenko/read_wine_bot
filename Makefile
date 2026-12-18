# `make check` is the one gate: the agent, a git hook and CI all run it.
# The tools run at @latest: a new release can add a lint finding to unchanged code. Fix it like any other.
GOLANGCI_LINT ?= go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest
GOVULNCHECK   ?= go run golang.org/x/vuln/cmd/govulncheck@latest
DEADCODE      ?= go run golang.org/x/tools/cmd/deadcode@latest

.PHONY: check tidy build lint test vuln deadcode fmt

check: tidy build lint test vuln deadcode ## Run every gate; a task is done only when this passes.

tidy: ## Fail when go.mod or go.sum is out of step with the code.
	go mod tidy -diff
	go mod verify

build:
	go build ./...

lint: ## Formatting, bug checks, the import rule and the dependency allowlist.
	$(GOLANGCI_LINT) run ./...

test: ## The race detector finds data races; shuffle finds tests that depend on order.
	go test -race -shuffle=on ./...

vuln: ## Known vulnerabilities in the code paths the program can reach.
	$(GOVULNCHECK) ./...

deadcode: ## Functions nothing calls: delete them rather than keep them "for later".
	@out="$$($(DEADCODE) -test ./...)"; if [ -n "$$out" ]; then echo "unreachable functions:"; echo "$$out"; exit 1; fi

fmt: ## Rewrite files with gofumpt and goimports.
	$(GOLANGCI_LINT) fmt ./...
