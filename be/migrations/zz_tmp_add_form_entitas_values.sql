-- SEMENTARA — hapus setelah dieksekusi sekali.
--
-- Menambahkan 2 nilai baru ke enum form_entitas (dipakai QR FR.AK.07 & FR.MAPA.01)
-- pada database yang sudah terlanjur dibuat sebelum migrasi 000011 diperbarui
-- (enum type sudah ada, sehingga 000011 tidak dijalankan ulang).
--
-- Aman dijalankan berulang (IF NOT EXISTS) dan tidak dipakai dalam transaksi yang
-- sama. Jalankan sekali, mis.:
--   docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d lsp \
--     < be/migrations/zz_tmp_add_form_entitas_values.sql
ALTER TYPE form_entitas ADD VALUE IF NOT EXISTS 'penyesuaian_wajar';  -- FR.AK.07
ALTER TYPE form_entitas ADD VALUE IF NOT EXISTS 'rencana_asesmen';    -- FR.MAPA.01
