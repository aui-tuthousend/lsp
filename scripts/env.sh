#!/usr/bin/env sh
#
# Dimuat dari Makefile dengan `. ./scripts/env.sh` (dijalankan dari root repo).
#
# Memuat be/.env lalu memilih endpoint Postgres & Redis berdasarkan APP_ENV:
#   development -> lokal  (POSTGRES_DSN_LOCAL  / REDIS_ADDR_LOCAL)
#   production  -> remote (POSTGRES_DSN_REMOTE / REDIS_ADDR_REMOTE)
#
# Setelah dimuat tersedia:
#   POSTGRES_DSN  -> dibaca program Go (config.Load)
#   REDIS_ADDR    -> dibaca program Go
#   TARGET_DSN    -> diisi HANYA pada production, agar scripts/db/* memakai
#                    koneksi remote (docker run psql). Pada development
#                    TARGET_DSN dikosongkan agar scripts/db/* memakai container
#                    Postgres lokal (LOCAL_PG_CONTAINER).

ENV_FILE="${ENV_FILE:-be/.env}"
if [ ! -f "$ENV_FILE" ]; then
    echo "env file tidak ditemukan: $ENV_FILE" >&2
    return 1 2>/dev/null || exit 1
fi

set -a
. "$ENV_FILE"
set +a

case "${APP_ENV:-development}" in
    production | prod)
        if [ -z "${POSTGRES_DSN_REMOTE:-}" ] || [ -z "${REDIS_ADDR_REMOTE:-}" ]; then
            echo "APP_ENV=production butuh POSTGRES_DSN_REMOTE & REDIS_ADDR_REMOTE di $ENV_FILE" >&2
            return 1 2>/dev/null || exit 1
        fi
        export POSTGRES_DSN="$POSTGRES_DSN_REMOTE"
        export REDIS_ADDR="$REDIS_ADDR_REMOTE"
        export TARGET_DSN="$POSTGRES_DSN_REMOTE"
        ;;
    *)
        export POSTGRES_DSN="${POSTGRES_DSN_LOCAL:-}"
        export REDIS_ADDR="${REDIS_ADDR_LOCAL:-}"
        unset TARGET_DSN
        ;;
esac
