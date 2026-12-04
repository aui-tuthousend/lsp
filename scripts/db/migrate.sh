#!/usr/bin/env bash
#
# Terapkan migrasi SQL per-modul ke Postgres.
#
# Pemakaian:
#   scripts/db/migrate.sh [module|all]     (default: all)
#
# Modul diambil dari nama folder di be/migrations (mis. 10_praasesmen).
# Nama pendek tanpa prefix angka juga diterima (mis. 'praasesmen').
#
# Target koneksi:
#   - Jika env TARGET_DSN diisi -> via docker run postgres:16-alpine (Neon/remote).
#   - Jika tidak -> container lokal (LOCAL_PG_CONTAINER, default lsp-postgres).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS_DIR="$(cd "$SCRIPT_DIR/../../be/migrations" && pwd)"
MODULE="${1:-all}"

# --- resolusi daftar folder modul sesuai urutan terapkan ---------------------
resolve_dirs() {
    if [ "$MODULE" = "all" ]; then
        find "$MIGRATIONS_DIR" -mindepth 1 -maxdepth 1 -type d | sort
        return
    fi
    if [ -d "$MIGRATIONS_DIR/$MODULE" ]; then
        echo "$MIGRATIONS_DIR/$MODULE"
        return
    fi
    local match
    match="$(find "$MIGRATIONS_DIR" -mindepth 1 -maxdepth 1 -type d -name "*_$MODULE" | sort)"
    if [ -z "$match" ]; then
        echo "Modul tidak ditemukan: $MODULE" >&2
        exit 1
    fi
    echo "$match"
}

# --- runner SQL --------------------------------------------------------------
run_sql_file() {
    local file="$1"
    echo "==> Menerapkan $file"
    if [ -n "${TARGET_DSN:-}" ]; then
        docker run --rm -i postgres:16-alpine psql "$TARGET_DSN" -v ON_ERROR_STOP=1 < "$file"
    else
        docker exec -i "${LOCAL_PG_CONTAINER:-lsp-postgres}" psql -v ON_ERROR_STOP=1 -U postgres -d "${LOCAL_PG_DATABASE:-lsp}" < "$file"
    fi
}

# --- iterasi folder (sorted) lalu file (sorted) ------------------------------
while IFS= read -r dir; do
    [ -n "$dir" ] || continue
    while IFS= read -r file; do
        [ -n "$file" ] || continue
        run_sql_file "$file"
    done < <(find "$dir" -maxdepth 1 -name '*.sql' | sort)
done < <(resolve_dirs)

echo "==> Selesai."
