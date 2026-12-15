# syntax=docker/dockerfile:1
#
# Image produksi untuk Worker (cmd/worker). Build dari root repo:
#   docker build -f docker/worker.Dockerfile -t <registry>/lsp-worker:latest .
#
# Binary statis (CGO off) + base alpine minimal. Sama seperti api.Dockerfile
# tapi entrypoint berbeda.

# --- Build stage ---
FROM golang:1.26-alpine AS build
WORKDIR /src

# Cache dependency lebih dulu.
COPY be/go.mod be/go.sum ./
RUN go mod download

# Salin sumber lalu build.
COPY be/ ./
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build -trimpath -ldflags="-s -w" -o /out/worker ./cmd/worker

# --- Runtime stage ---
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=build /out/worker /app/worker
ENV TZ=Asia/Jakarta
USER 1000:1000
ENTRYPOINT ["/app/worker"]
