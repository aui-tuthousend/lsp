# PostgreSQL untuk pengembangan lokal.
# Migrasi di folder ./migrations otomatis dijalankan saat volume data masih kosong.
FROM postgres:16-alpine

ENV POSTGRES_USER=postgres \
    POSTGRES_PASSWORD=postgres \
    POSTGRES_DB=lsp

# Migrasi tersusun per-modul (subfolder). Entrypoint resmi tidak menelusuri
# subfolder, jadi kita salin ke /migrations lalu jalankan lewat script init.
COPY be/migrations/ /migrations/
COPY docker/postgres-init.sh /docker-entrypoint-initdb.d/00_run_migrations.sh

EXPOSE 5432
