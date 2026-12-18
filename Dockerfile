# Web: build the Mini App. Only the built files leave this stage; npm and node_modules do not.
# Node 26 LTS slim (glibc, so the lockfile's native packages match Ubuntu CI).
FROM node:26-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts
COPY web/ ./
RUN npm run build

# Build: Debian, like the other stages. Pure Go, so CGO stays off and the binary is static. It embeds the web build.
FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/internal/webapp/dist ./internal/webapp/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /bot .

# Run: distroless static (Debian) ships CA certs (Telegram HTTPS) and a nonroot user.
FROM gcr.io/distroless/static:nonroot
COPY --from=build /bot /bot
EXPOSE 8080
ENTRYPOINT ["/bot"]
