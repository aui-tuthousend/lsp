#!/usr/bin/env bash
#
# Hapus tabel untuk modul terpilih (DROP TABLE ... CASCADE) dalam urutan terbalik.
#
# Pemakaian:
#   scripts/db/drop.sh [module|all]
#
# Nama tabel diambil dari statement "CREATE TABLE IF NOT EXISTS <name>" pada
# tiap file migrasi modul terpilih, lalu di-DROP dalam urutan terbalik.
#
# Target koneksi sama dengan migrate.sh:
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

# --- kumpulkan nama tabel (urutan terapkan) ----------------------------------
tables=()
while IFS= read -r dir; do
    [ -n "$dir" ] || continue
    while IFS= read -r file; do
        [ -n "$file" ] || continue
        while IFS= read -r name; do
            [ -n "$name" ] || continue
            tables+=("$name")
        done < <(grep -oiE 'CREATE TABLE IF NOT EXISTS[[:space:]]+"?[A-Za-z_]+"?' "$file" \
            | sed -E 's/.*IF NOT EXISTS[[:space:]]+//I' | tr -d '"')
    done < <(find "$dir" -maxdepth 1 -name '*.sql' | sort)
done < <(resolve_dirs)

if [ "${#tables[@]}" -eq 0 ]; then
    echo "Tidak ada tabel yang ditemukan untuk modul: $MODULE" >&2
    exit 1
fi

# --- susun SQL DROP dalam urutan terbalik ------------------------------------
sql=""
for ((i = ${#tables[@]} - 1; i >= 0; i--)); do
    sql+="DROP TABLE IF EXISTS ${tables[$i]} CASCADE;"$'\n'
    echo "==> DROP TABLE IF EXISTS ${tables[$i]} CASCADE;"
done

# --- jalankan -----------------------------------------------------------------
if [ -n "${TARGET_DSN:-}" ]; then
    printf '%s' "$sql" | docker run --rm -i postgres:16-alpine psql "$TARGET_DSN" -v ON_ERROR_STOP=1
else
    printf '%s' "$sql" | docker exec -i "${LOCAL_PG_CONTAINER:-lsp-postgres}" psql -v ON_ERROR_STOP=1 -U postgres -d "${LOCAL_PG_DATABASE:-lsp}"
fi

echo "==> Selesai."
