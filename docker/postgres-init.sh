#!/bin/sh
# Dijalankan sekali oleh entrypoint resmi Postgres saat volume data masih kosong.
#
# Entrypoint bawaan hanya mengeksekusi file .sql/.sh di LEVEL ATAS
# /docker-entrypoint-initdb.d dan tidak menelusuri subfolder. Karena migrasi kini
# tersusun per-modul (subfolder), script ini menerapkannya berurutan:
# folder diurutkan, lalu file .sql di dalamnya diurutkan.
set -e

for dir in $(find /migrations -mindepth 1 -maxdepth 1 -type d | sort); do
    for file in $(find "$dir" -maxdepth 1 -name '*.sql' | sort); do
        echo "==> Menerapkan $file"
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$file"
    done
done
