-- T17: gerbang rubrik jalur Worker + pemisahan kontrak indikator AI dari
-- kriteria rubrik LSP.
--
-- Dua masalah yang diselesaikan berkas ini:
--
-- 1. **Status rubrik di potret AI adalah klaim engine, bukan fakta LSP.**
--    `remote_assessment_ai_runs.rubric_status` berisi status rubrik yang dikirim
--    engine Alumada tentang rubrik ALUMADA ("disahkan_instruktur"). Kolom itu
--    berguna sebagai provenance -- ia menjawab "engine ini menghitung dengan
--    rubrik apa" -- tetapi TIDAK BOLEH dibaca sebagai status pengesahan rubrik
--    LSP. Dua kolom baru memisahkan keduanya: `lsp_rubric_status` dan
--    `lsp_rubric_id`.
--
-- 2. **21 indikator AI dan 7 kriteria LSP adalah dua kelompok identitas yang
--    berbeda dan tidak punya irisan.** Keduanya sudah tersimpan di tabel
--    berbeda (remote_assessment_ai_indicators vs rubrik.indicators), tetapi
--    belum ada yang mencegah pembaca menyamakan keduanya. `indicator_map_status`
--    menandai bahwa sebuah run belum punya pemetaan, sehingga skor rubrik
--    ditolak secara eksplisit alih-alih ditebak dari kemiripan nama.
--
-- Yang TIDAK dilakukan berkas ini: menentukan pemetaan substantif 21 indikator
-- ke 7 kriteria. Itu tugas T19 dan harus divalidasi instruktur. Skema ini hanya
-- menyediakan tempat untuk menyatakannya, dan pagar agar ketiadaannya tidak
-- berubah diam-diam menjadi skor.

-- ---------------------------------------------------------------------------
-- 1. Status rubrik LSP pada potret AI.
-- ---------------------------------------------------------------------------
--
-- NULLABLE dengan sengaja. Run yang tersimpan sebelum T17 (dan run yang
-- rubriknya tidak ditemukan) tidak punya nilai ini, dan menuliskan nilai
-- default apa pun di sini berarti mengarang fakta pengesahan. Pembaca wajib
-- memperlakukan NULL sebagai "tidak diketahui", bukan "draf" maupun "disahkan".
ALTER TABLE remote_assessment_ai_runs
    ADD COLUMN IF NOT EXISTS lsp_rubric_id     varchar(32),
    ADD COLUMN IF NOT EXISTS lsp_rubric_status varchar(40);

COMMENT ON COLUMN remote_assessment_ai_runs.rubric_status IS
    'Klaim ENGINE tentang rubrik Alumada (provenance). BUKAN status rubrik LSP.';
COMMENT ON COLUMN remote_assessment_ai_runs.lsp_rubric_status IS
    'Status pengesahan rubrik LSP saat run disimpan; dibaca dari '
    'remote_assessment_rubrics. NULL = tidak diketahui (run lama / rubrik tidak ada).';

ALTER TABLE remote_assessment_ai_runs
    DROP CONSTRAINT IF EXISTS ck_raa_ai_runs_lsp_rubric_status;
ALTER TABLE remote_assessment_ai_runs
    ADD CONSTRAINT ck_raa_ai_runs_lsp_rubric_status
    CHECK (lsp_rubric_status IS NULL OR lsp_rubric_status IN ('draf', 'disahkan'));

-- ---------------------------------------------------------------------------
-- 2. Penanda status pemetaan indikator AI -> kriteria LSP.
-- ---------------------------------------------------------------------------
--
-- Nilai sah:
--   'belum_dipetakan' -- TIDAK ADA pemetaan; skor rubrik dari run ini dilarang.
--   'dipetakan'       -- pemetaan ada (T19). Skor masih tunduk pada gerbang
--                        rubrik: rubrik LSP wajib 'disahkan'.
--
-- Default 'belum_dipetakan' bukan kehati-hatian berlebihan: sampai T19
-- disahkan instruktur, setiap run MEMANG belum punya pemetaan. Default yang
-- permisif akan membuat celah ini tidak terlihat sampai ada skor terbit.
ALTER TABLE remote_assessment_ai_runs
    ADD COLUMN IF NOT EXISTS indicator_map_status varchar(20) NOT NULL
    DEFAULT 'belum_dipetakan';

ALTER TABLE remote_assessment_ai_runs
    DROP CONSTRAINT IF EXISTS ck_raa_ai_runs_indicator_map;
ALTER TABLE remote_assessment_ai_runs
    ADD CONSTRAINT ck_raa_ai_runs_indicator_map
    CHECK (indicator_map_status IN ('belum_dipetakan', 'dipetakan'));

COMMENT ON COLUMN remote_assessment_ai_runs.indicator_map_status IS
    'Apakah run ini punya pemetaan indikator AI -> kriteria LSP (T19). '
    'belum_dipetakan = skor rubrik dari run ini dilarang.';

-- ---------------------------------------------------------------------------
-- 3. Daftar indikator AI yang dikenali LSP.
-- ---------------------------------------------------------------------------
--
-- Tabel ini adalah DAFTAR TERTUTUP kosakata Alumada. Gunanya bukan validasi
-- bentuk data -- indikator yang tidak terdaftar tetap disimpan sebagai
-- observasi (keputusan T17: pengukuran tidak boleh hilang karena kosakata
-- berubah). Gunanya adalah membuat perbedaan kosakata TERUKUR: berapa
-- indikator yang dikirim engine, berapa yang dikenali, dan apakah ada yang
-- bertambah tanpa sepengetahuan LSP.
--
-- Diisi lewat migrasi berikutnya saat T19; tabel kosong berarti "belum ada
-- yang terdaftar", bukan "tidak ada indikator".
CREATE TABLE IF NOT EXISTS remote_assessment_ai_indicator_vocab (
    indicator_id   varchar(60) PRIMARY KEY,
    nama           text,
    satuan         varchar(30),
    -- Kelompok indikator menurut engine (pose/kinematik/temporal). NULL bila
    -- engine tidak menyebutkannya; jangan diisi tebakan.
    kelompok       varchar(30),
    dicatat_pada   timestamp with time zone NOT NULL DEFAULT now()
);

COMMENT ON TABLE remote_assessment_ai_indicator_vocab IS
    'Kosakata indikator AI (Alumada). BUKAN kriteria rubrik LSP: dua kelompok '
    'identitas ini tidak punya irisan dan tidak boleh dikonversi otomatis.';

-- ---------------------------------------------------------------------------
-- 3b. Status rubrik LSP pada RINGKASAN, supaya bisa dibaca klien.
-- ---------------------------------------------------------------------------
--
-- Tanpa kolom ini, GET /hasil-ai hanya bisa menampilkan `rubric_status` milik
-- engine ("disahkan_instruktur"), dan pembaca akan menyimpulkan rubrik LSP
-- sudah disahkan -- padahal itu klaim tentang rubrik Alumada. Terbukti pada
-- uji endpoint: respons menampilkan disahkan_instruktur tanpa pembeda apa pun.
ALTER TABLE remote_assessment_ai_summaries
    ADD COLUMN IF NOT EXISTS lsp_rubric_id     varchar(32),
    ADD COLUMN IF NOT EXISTS lsp_rubric_status varchar(40),
    ADD COLUMN IF NOT EXISTS indicator_map_status varchar(20) NOT NULL
        DEFAULT 'belum_dipetakan';

ALTER TABLE remote_assessment_ai_summaries
    DROP CONSTRAINT IF EXISTS ck_raa_ai_summaries_lsp_status;
ALTER TABLE remote_assessment_ai_summaries
    ADD CONSTRAINT ck_raa_ai_summaries_lsp_status
    CHECK (lsp_rubric_status IS NULL OR lsp_rubric_status IN ('draf', 'disahkan'));

ALTER TABLE remote_assessment_ai_summaries
    DROP CONSTRAINT IF EXISTS ck_raa_ai_summaries_indicator_map;
ALTER TABLE remote_assessment_ai_summaries
    ADD CONSTRAINT ck_raa_ai_summaries_indicator_map
    CHECK (indicator_map_status IN ('belum_dipetakan', 'dipetakan'));

COMMENT ON COLUMN remote_assessment_ai_summaries.rubric_status IS
    'Klaim ENGINE tentang rubrik Alumada. BUKAN status rubrik LSP.';
COMMENT ON COLUMN remote_assessment_ai_summaries.lsp_rubric_status IS
    'Status rubrik LSP dari remote_assessment_rubrics. NULL = tidak diketahui.';

-- ---------------------------------------------------------------------------
-- 4. Larangan menulis skor rubrik dari indikator AI.
-- ---------------------------------------------------------------------------
--
-- Ditegakkan di tingkat DB, bukan hanya di kode, karena inilah klaim yang
-- paling merusak bila dilanggar: sebuah angka teknik muncul di
-- technical_score seolah-olah asesor yang menilainya.
--
-- Trigger ini menjaga invarian yang sudah ada (skor hanya pada batas
-- VERIFIED) dan menambahkan satu yang baru: baris bertanda `ai_derived` wajib
-- menunjuk run AI lewat `ai_source_run_id`. Tanpa rujukan itu, "skor turunan
-- AI" tidak bisa ditelusuri ke perhitungan mana pun -- dan skor yang tidak
-- bisa ditelusuri lebih buruk daripada tidak ada skor.
CREATE OR REPLACE FUNCTION raa_tolak_skor_dari_ai() RETURNS trigger AS $$
BEGIN
    IF NEW.ai_derived IS TRUE THEN
        IF NEW.ai_source_run_id IS NULL THEN
            RAISE EXCEPTION
                'baris bertanda ai_derived wajib menyebut ai_source_run_id (idx %)',
                NEW.idx;
        END IF;
        IF NEW.boundary_source <> 'VERIFIED' THEN
            RAISE EXCEPTION
                'skor turunan AI hanya boleh pada batas VERIFIED (idx %)', NEW.idx;
        END IF;
        -- Skor turunan AI tidak boleh mengaku dinilai asesor. Kalau scored_by
        -- terisi, dua klaim kepemilikan hidup di satu baris dan tidak ada cara
        -- membedakan mana yang berlaku.
        IF NEW.scored_by IS NOT NULL THEN
            RAISE EXCEPTION
                'baris ai_derived tidak boleh punya scored_by (idx %)', NEW.idx;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE remote_assessment_movements
    ADD COLUMN IF NOT EXISTS ai_derived boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS ai_source_run_id varchar(32);

COMMENT ON COLUMN remote_assessment_movements.ai_derived IS
    'true = skor pada baris ini berasal dari pemetaan indikator AI (T19), '
    'bukan dari penilaian asesor. Selalu false selama pemetaan belum disahkan.';
COMMENT ON COLUMN remote_assessment_movements.ai_source_run_id IS
    'Run AI yang menjadi sumber skor turunan; wajib bila ai_derived = true.';

DROP TRIGGER IF EXISTS raa_tolak_skor_dari_ai ON remote_assessment_movements;
CREATE TRIGGER raa_tolak_skor_dari_ai
    BEFORE INSERT OR UPDATE ON remote_assessment_movements
    FOR EACH ROW EXECUTE FUNCTION raa_tolak_skor_dari_ai();
