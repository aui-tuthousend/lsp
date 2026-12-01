-- Menambah status APPROVED pada asesmen mandiri APL-02.
--
-- Status ini di-set ketika asesor menyetujui dan menandatangani QR persetujuan
-- APL-02 (scan QR oleh asesor). Sebelumnya siklus: DRAFT -> SUBMITTED ->
-- REVIEWED; kini REVIEWED -> APPROVED setelah tanda tangan asesor.
--
-- Catatan: ALTER TYPE ... ADD VALUE tidak boleh dijalankan di dalam blok
-- transaksi eksplisit; migrasi ini dijalankan dalam mode autocommit.
ALTER TYPE independent_assessment_status ADD VALUE IF NOT EXISTS 'APPROVED';
