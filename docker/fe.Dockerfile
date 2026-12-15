# syntax=docker/dockerfile:1
#
# Image untuk Frontend (TanStack Start SSR). Build dari root repo:
#   docker build -f docker/fe.Dockerfile -t lsp-fe:local .
#
# Runtime SSR memakai Node langsung lewat `docker/fe-server.mjs`, BUKAN
# `vite preview`. Preview menjalankan SSR di dalam `workerd` yang memblokir
# fetch ke alamat loopback/privat ("connecting to 127.0.0.1:8090 is not
# allowed"), padahal API dev ada di 127.0.0.1:8090 — login gagal dengan
# "fetch failed" walau API sehat. Lihat komentar di fe-server.mjs.

# --- Build stage ---
FROM oven/bun:1.2-debian AS build
WORKDIR /src

# Cache dependency lebih dulu.
COPY fe/package.json fe/bun.lock ./
RUN bun install --frozen-lockfile

# Salin sumber lalu build.
COPY fe/ ./
RUN bun run build

# --- Runtime stage ---
FROM node:22-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Hasil build + dependency. `src/` tidak diperlukan lagi karena SSR dijalankan
# dari bundle `dist/server`, bukan dari plugin Vite yang membaca sumber.
COPY --from=build /src/dist ./dist
COPY --from=build /src/node_modules ./node_modules
COPY --from=build /src/package.json ./
COPY docker/fe-server.mjs ./fe-server.mjs

ENV TZ=Asia/Jakarta
ENV HOST=0.0.0.0
ENV PORT=3010
ENV NODE_ENV=production
EXPOSE 3010
ENTRYPOINT ["node", "/app/fe-server.mjs"]