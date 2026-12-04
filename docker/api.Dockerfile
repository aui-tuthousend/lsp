# syntax=docker/dockerfile:1
#
# Image produksi untuk API (cmd/api). Build dari root repo:
#   docker build -f docker/api.Dockerfile -t <registry>/lsp-api:latest .
#
# Binary statis (CGO off) + base alpine minimal.

# --- Build stage ---
FROM golang:1.26-alpine AS build
WORKDIR /src

# Cache dependency lebih dulu.
COPY be/go.mod be/go.sum ./
RUN go mod download

# Salin sumber lalu build.
COPY be/ ./
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# --- Runtime stage ---
FROM alpine:3.20
# ca-certificates: koneksi TLS ke Neon/Layerbase/R2/Mailgun. tzdata: zona waktu.
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=build /out/api /app/api
ENV TZ=Asia/Jakarta
EXPOSE 8080
USER 1000:1000
ENTRYPOINT ["/app/api"]
