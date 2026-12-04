#!/usr/bin/env bash
#
# Salin SELURUH data dari Postgres lokal -> Postgres target (Neon/remote).
#
# Pemakaian:
#   scripts/db/sync.sh                        # target = $POSTGRES_DSN_REMOTE
#   SYNC_TARGET_DSN=postgres://... scripts/db/sync.sh
#
# Prasyarat: skema di target sudah dimigrasi (mis. APP_ENV=production make migrate).
# PERINGATAN: seluruh tabel di target dikosongkan (TRUNCATE) lalu diisi ulang dari
# lokal. Data yang ada di target akan hilang.
set -euo pipefail

LOCAL_PG_CONTAINER="${LOCAL_PG_CONTAINER:-lsp-postgres}"
LOCAL_PG_DATABASE="${LOCAL_PG_DATABASE:-lsp}"
TARGET_DSN="${SYNC_TARGET_DSN:-${POSTGRES_DSN_REMOTE:-}}"
PG_IMAGE="${PG_IMAGE:-postgres:16-alpine}"

if [ -z "$TARGET_DSN" ]; then
    echo "Target kosong: set SYNC_TARGET_DSN atau isi POSTGRES_DSN_REMOTE di be/.env" >&2
    exit 1
fi

# --add-host membuat 'host.docker.internal' menunjuk ke host (berguna bila target
# adalah Postgres lokal, mis. untuk pengujian). Tidak berpengaruh untuk Neon.
docker_psql() {
    docker run --rm -i --add-host=host.docker.internal:host-gateway "$PG_IMAGE" psql "$TARGET_DSN" "$@"
}

echo "==> Sumber : container $LOCAL_PG_CONTAINER, db $LOCAL_PG_DATABASE"
echo "==> Target : remote (DSN disamarkan)"

echo "==> Mengosongkan seluruh tabel di target"
docker_psql -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE r record;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    LOOP
        EXECUTE format('TRUNCATE TABLE public.%I CASCADE', r.tablename);
    END LOOP;
END $$;
SQL

echo "==> Menyalin data lokal -> target"
docker exec "$LOCAL_PG_CONTAINER" pg_dump -U postgres -d "$LOCAL_PG_DATABASE" \
    --data-only --no-owner --no-privileges \
    | docker_psql -v ON_ERROR_STOP=1

echo "==> Selesai."
