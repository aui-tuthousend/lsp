SHELL := /bin/sh

ENV_FILE := be/.env
COMPOSE  := docker compose
API_MAIN := ./cmd/api/main.go
WORKER_MAIN := ./cmd/worker/main.go
SEED_MAIN := ./cmd/seed/main.go
R2_CLEAN_MAIN := ./cmd/r2clean/main.go

.DEFAULT_GOAL := help

.PHONY: help dev up down stop restart logs ps run worker seed migrate migrate-module db-drop db-drop-all db-sync psql redis-cli build test fmt vet tidy fe-install fe-dev fe-build fe-typecheck r2-cors r2-clean clean stack-up stack-down stack-logs stack-ps alumada-start alumada-stop

# Semua target yang menyentuh Postgres/Redis memuat scripts/env.sh, yang memilih
# endpoint sesuai APP_ENV di be/.env:
#   APP_ENV=development -> Postgres & Redis lokal
#   APP_ENV=production  -> Postgres Neon & Redis Layerbase

help: ## Tampilkan daftar target
	@echo "Target yang tersedia:"
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

up: ## Jalankan Postgres + Dragonfly di Docker dan tunggu siap
	$(COMPOSE) up -d --build --wait

down: ## Hentikan Postgres + Dragonfly (data tetap tersimpan)
	$(COMPOSE) down

stop: down ## Alias untuk down

restart: ## Restart container Postgres + Dragonfly
	$(COMPOSE) restart

logs: ## Ikuti log container
	$(COMPOSE) logs -f

ps: ## Tampilkan status container
	$(COMPOSE) ps

dev: ## Jalankan API (Go) + dev server FE sekaligus (endpoint sesuai APP_ENV)
	@. ./scripts/env.sh || exit 1; \
	trap 'kill 0' INT TERM; \
	( go -C be run $(API_MAIN) ) & \
	( cd fe && ./node_modules/.bin/vite dev --host ) & \
	wait

run: ## Jalankan API saja (endpoint sesuai APP_ENV di be/.env)
	@. ./scripts/env.sh || exit 1; go -C be run $(API_MAIN)

worker: ## Jalankan worker saja (endpoint sesuai APP_ENV di be/.env)
	@. ./scripts/env.sh || exit 1; go -C be run $(WORKER_MAIN)

seed: ## Isi master data & user contoh ke Postgres (endpoint sesuai APP_ENV)
	@. ./scripts/env.sh || exit 1; go -C be run $(SEED_MAIN)

migrate: ## Terapkan seluruh migrasi (per-modul, idempoten) ke Postgres sesuai APP_ENV
	@. ./scripts/env.sh || exit 1; bash scripts/db/migrate.sh all

migrate-module: ## Terapkan migrasi satu modul, mis. make migrate-module M=praasesmen
	@test -n "$(M)" || { echo "M wajib diisi, mis. make migrate-module M=praasesmen"; exit 1; }
	@. ./scripts/env.sh || exit 1; bash scripts/db/migrate.sh $(M)

db-drop: ## Hapus tabel satu modul, mis. make db-drop M=praasesmen
	@test -n "$(M)" || { echo "M wajib diisi, mis. make db-drop M=praasesmen"; exit 1; }
	@. ./scripts/env.sh || exit 1; bash scripts/db/drop.sh $(M)

db-drop-all: ## Hapus seluruh tabel aplikasi
	@. ./scripts/env.sh || exit 1; bash scripts/db/drop.sh all

db-sync: ## Salin SELURUH data Postgres lokal -> Neon (timpa data target; butuh CONFIRM=yes)
	@test "$(CONFIRM)" = "yes" || { echo "Menimpa SELURUH data di target. Jalankan: make db-sync CONFIRM=yes"; exit 1; }
	@. ./scripts/env.sh || exit 1; bash scripts/db/sync.sh

psql: ## Masuk ke shell psql
	$(COMPOSE) exec postgres psql -U postgres -d lsp

redis-cli: ## Masuk ke shell redis-cli pada Dragonfly
	$(COMPOSE) exec dragonfly redis-cli

build: ## Kompilasi seluruh paket backend
	go -C be build ./...

test: ## Jalankan seluruh test backend
	go -C be test ./...

fmt: ## Format kode Go backend
	gofmt -w be/cmd be/internal

vet: ## Jalankan go vet backend
	go -C be vet ./...

tidy: ## Rapikan dependency backend
	go -C be tidy

fe-install: ## Install dependency frontend (bun)
	cd fe && bun install

fe-dev: ## Jalankan dev server frontend (bisa diakses dari device lain di jaringan)
	cd fe && ./node_modules/.bin/vite dev --host

fe-build: ## Build frontend
	cd fe && ./node_modules/.bin/vite build

fe-typecheck: ## Typecheck frontend
	cd fe && ./node_modules/.bin/tsc --noEmit

r2-cors: ## Terapkan CORS policy bucket R2 dari be/cors.json (via bunx wrangler)
	@set -a; [ -f $(ENV_FILE) ] && . ./$(ENV_FILE); set +a; \
	test -n "$$R2_BUCKET" || { echo "R2_BUCKET belum diisi di $(ENV_FILE)"; exit 1; }; \
	bunx wrangler r2 bucket cors set "$$R2_BUCKET" --file be/cors.json --force

r2-clean: ## Hapus SEMUA objek di bucket R2 (destruktif; butuh CONFIRM=yes)
	@test "$(CONFIRM)" = "yes" || { echo "Destruktif: menghapus SEMUA objek di bucket R2. Jalankan: make r2-clean CONFIRM=yes"; exit 1; }
	@. ./scripts/env.sh || exit 1; go -C be run $(R2_CLEAN_MAIN) --yes

clean: ## Hentikan container dan hapus volume data
	$(COMPOSE) down -v

# --- Stack Docker lengkap (Postgres + Dragonfly + API + Worker + FE) ---
#
# Semua service `restart: unless-stopped`, jadi stack naik sendiri setelah reboot
# selama Docker daemon aktif. Server ML Alumada tetap di host (systemd user
# service `alumada-server`) karena image torch+mediapipe+model tidak muat di disk.

stack-up: ## Build & jalankan seluruh stack (API+Worker+FE+DB) di Docker
	$(COMPOSE) -f docker-compose.dev.yml up -d --build

stack-down: ## Hentikan stack (data Postgres & storage tetap tersimpan)
	$(COMPOSE) -f docker-compose.dev.yml down

stack-logs: ## Ikuti log stack
	$(COMPOSE) -f docker-compose.dev.yml logs -f

stack-ps: ## Status stack
	$(COMPOSE) -f docker-compose.dev.yml ps

alumada-start: ## Jalankan server ML Alumada (systemd user service, port 8081)
	systemctl --user start alumada-server

alumada-stop: ## Hentikan server ML Alumada
	systemctl --user stop alumada-server
