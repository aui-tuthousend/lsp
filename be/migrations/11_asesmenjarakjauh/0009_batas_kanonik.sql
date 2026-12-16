-- T18: representasi kanonik batas gerakan + hash yang bisa diverifikasi ulang.
--
-- Masalah: `batas_sha256` sudah ada sejak T04 tetapi tidak pernah diisi (selalu
-- NULL pada mode manual), dan tidak ada dokumen yang memungkinkan hash
-- diverifikasi ulang. Hash tanpa isi yang di-hash hanya bisa dipercaya, tidak
-- bisa diperiksa -- dan bukti yang tidak bisa diperiksa bukan bukti.
--
-- Yang ditambahkan di sini:
--
-- 1. `batas_kanonik` -- dokumen JSON kanonik yang menghasilkan hash. Disimpan
--    bersama run supaya verifikasi tidak perlu menebak aturan kanonisasi yang
--    berlaku saat run itu dibuat.
-- 2. `batas_kanonik_version` -- versi aturan kanonisasi. Naik bila aturan
--    berubah. Hash dari versi berbeda TIDAK sebanding; tanpa penanda ini,
--    perubahan format akan terbaca sebagai "batasnya berubah".
-- 3. `batas_sumber` -- dari mana batas berasal (`manual`/`propose`). Dua mode
--    ini menghasilkan batas berbeda secara alami; mencatatnya membuat
--    perbedaan hash antar-mode bisa dijelaskan, bukan tampak seperti anomali.
--
-- Kolom `batas_sha256` sudah ada dan TIDAK diubah tipenya. Constraint lamanya
-- (`~ '^[0-9a-f]{64}$'`) justru yang diinginkan: hash kapital atau terpotong
-- akan membuat perbandingan dengan hitung-ulang selalu gagal dan menyamarkan
-- sebabnya sebagai "batas berubah".

ALTER TABLE remote_assessment_ai_runs
    ADD COLUMN IF NOT EXISTS batas_kanonik         jsonb,
    ADD COLUMN IF NOT EXISTS batas_kanonik_version integer,
    ADD COLUMN IF NOT EXISTS batas_sumber          varchar(20);

COMMENT ON COLUMN remote_assessment_ai_runs.batas_sha256 IS
    'SHA-256 dokumen batas_kanonik pada kolom sebelah. BUKAN hash CSV mentah: '
    'CSV masih melewati validasi/normalisasi sebelum engine bekerja.';
COMMENT ON COLUMN remote_assessment_ai_runs.batas_kanonik IS
    'Dokumen kanonik (T18) yang di-hash: idx, movement_id, start_frame, '
    'end_frame, boundary_source. Disimpan agar hash bisa diverifikasi ulang.';
COMMENT ON COLUMN remote_assessment_ai_runs.batas_kanonik_version IS
    'Versi aturan kanonisasi. Hash beda versi tidak sebanding.';
COMMENT ON COLUMN remote_assessment_ai_runs.batas_sumber IS
    'manual = dari CSV reviewer; propose = detektor. Berguna untuk menjelaskan '
    'perbedaan hash antar-mode.';

ALTER TABLE remote_assessment_ai_runs
    DROP CONSTRAINT IF EXISTS ck_raa_ai_runs_batas_kanonik;
ALTER TABLE remote_assessment_ai_runs
    ADD CONSTRAINT ck_raa_ai_runs_batas_kanonik
    -- Hash dan dokumen harus ada bersama atau tidak sama sekali. Hash tanpa
    -- dokumen tidak bisa diverifikasi; dokumen tanpa hash tidak mengikat apa
    -- pun. Kombinasi setengah hanya menghasilkan klaim integritas yang salah.
    CHECK (
        (batas_sha256 IS NULL AND batas_kanonik IS NULL)
        OR (batas_sha256 IS NOT NULL AND batas_kanonik IS NOT NULL)
    );

ALTER TABLE remote_assessment_ai_runs
    DROP CONSTRAINT IF EXISTS ck_raa_ai_runs_batas_sumber;
ALTER TABLE remote_assessment_ai_runs
    ADD CONSTRAINT ck_raa_ai_runs_batas_sumber
    CHECK (batas_sumber IS NULL OR batas_sumber IN ('manual', 'propose'));
