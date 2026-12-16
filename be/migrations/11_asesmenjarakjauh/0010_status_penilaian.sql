-- T20: pisahkan status segmentasi dari status penilaian rubrik pada job.
--
-- Masalah: `remote_assessment_jobs.status` hanya punya PENDING/PROCESSING/DONE/
-- FAILED. Ketiadaan nilai tengah memaksa dua kejadian yang sangat berbeda
-- diwakili oleh status yang sama:
--
--   * sidecar gagal total (video rusak, engine tidak bisa dijalankan) ->
--     TIDAK ada segmentasi, TIDAK ada observasi. FAILED memang benar.
--
--   * segmentasi dan observasi BERHASIL, tetapi penilaian rubrik ditolak
--     (rubrik masih draf, indikator `dua_arah` tanpa `target`) -> ada 19
--     gerakan terukur dan puluhan indikator yang sah diperiksa asesor.
--     Menandai job ini FAILED membuang pekerjaan yang sudah selesai dan
--     menyembunyikan observasi yang valid.
--
-- Karena itu ditambahkan:
--
-- 1. `assessment_status` -- hasil lapisan PENILAIAN saja: 'terbit' bila engine
--    menerbitkan laporan sah, 'ditolak' bila engine menolak, 'tidak_diminta'
--    bila segmen tidak diminta (mode off).
-- 2. `assessment_error` -- sebab penolakan, apa adanya dari engine. Alasan
--    "rubrik draf" harus terbaca sebagai masalah rubrik, bukan masalah teknis.
--
-- Status job TETAP tidak ditambah nilai baru: DONE + assessment_status=ditolak
-- berarti "analisis selesai, penilaian tidak terbit". Menambah nilai enum baru
-- akan memaksa setiap pemanggil lama (UI, laporan, query) menanganinya, dan
-- pemanggil yang lupa akan memperlakukannya sebagai status tak dikenal.
--
-- Pemisahan ini juga menjaga aturan T17/T18: kolom ini TIDAK menyatakan
-- apa pun tentang status rubrik LSP (itu `lsp_rubric_status` pada ringkasan
-- AI), dan TIDAK menyatakan bahwa skor boleh terbit.

ALTER TABLE remote_assessment_jobs
    ADD COLUMN IF NOT EXISTS assessment_status varchar(20),
    ADD COLUMN IF NOT EXISTS assessment_error  text;

ALTER TABLE remote_assessment_jobs
    DROP CONSTRAINT IF EXISTS ck_raa_jobs_assessment_status;
ALTER TABLE remote_assessment_jobs
    ADD CONSTRAINT ck_raa_jobs_assessment_status
    CHECK (
        assessment_status IS NULL
        OR assessment_status IN ('terbit', 'ditolak', 'tidak_diminta', 'gagal_teknis')
    );

COMMENT ON COLUMN remote_assessment_jobs.assessment_status IS
    'Status lapisan penilaian rubrik saja: terbit | ditolak | tidak_diminta | '
    'gagal_teknis. Tidak menyatakan status rubrik LSP dan tidak menyatakan '
    'boleh tidaknya skor terbit.';
COMMENT ON COLUMN remote_assessment_jobs.assessment_error IS
    'Sebab penolakan engine apa adanya (mis. rubrik draf, indikator tanpa '
    'target). Terpisah dari error_message yang menyatakan kegagalan analisis.';

-- `ditolak` wajib punya alasan: penolakan tanpa sebab tidak bisa
-- ditindaklanjuti dan akan terbaca sebagai kegagalan misterius.
ALTER TABLE remote_assessment_jobs
    DROP CONSTRAINT IF EXISTS ck_raa_jobs_assessment_alasan;
ALTER TABLE remote_assessment_jobs
    ADD CONSTRAINT ck_raa_jobs_assessment_alasan
    CHECK (
        assessment_status IS DISTINCT FROM 'ditolak'
        OR (assessment_error IS NOT NULL AND length(btrim(assessment_error)) > 0)
    );
