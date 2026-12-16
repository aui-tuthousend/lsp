-- Hasil analisis AI per indikator (T01): DIPISAH dari penilaian asesor.
--
-- Kenapa tabel sendiri, bukan kolom di remote_assessment_movements:
--
-- 1. Penilaian asesor (`indicator_scores`, `technical_score`, `scored_by`)
--    adalah keputusan manusia. Hasil AI adalah usulan. Menaruhnya di kolom yang
--    sama membuat satu UPDATE yang salah dapat menimpa keputusan asesor dengan
--    angka mesin, dan setelah itu tidak ada cara membedakan keduanya.
-- 2. `ck_remote_movements_score` sudah melarang `technical_score` terisi bila
--    `boundary_source != 'VERIFIED'`. Skor AI dihitung dari batas yang boleh
--    jadi masih PROPOSED, jadi secara skema ia memang tidak boleh masuk ke sana.
-- 3. Hasil AI harus bisa disimpan tanpa menunggu asesor, dan dihitung ulang saat
--    rubrik berubah, tanpa menyentuh satu pun baris penilaian.
--
-- Kolom `nilai` sengaja nullable: NULL = tidak terukur. Angka 0 adalah nilai sah
-- hasil pengukuran, jadi keduanya tidak boleh dilebur.

CREATE TABLE IF NOT EXISTS remote_assessment_ai_results (
    id               varchar(32)  PRIMARY KEY,
    job_id           varchar(32)  NOT NULL,             -- FK remote_assessment_jobs
    -- Gerakan yang dinilai. `idx` mengikuti remote_assessment_movements.idx;
    -- `movement_id` label model (mis. s1_g1), NULL bila label tak dikenal.
    idx              integer      NOT NULL,
    movement_id      varchar(30),
    -- Ringkasan tingkat gerakan dari engine.
    ai_score         real,                              -- NULL = tidak diterbitkan
    coverage         real         NOT NULL DEFAULT 0,
    status           varchar(30)  NOT NULL,
    boundary_source  boundary_source NOT NULL DEFAULT 'PROPOSED',
    -- Rentang bukti pada video sumber.
    start_frame      integer,
    end_frame        integer,
    start_s          real,
    end_s            real,
    engine_version   varchar(30),
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_ai_results_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    CONSTRAINT uq_raa_ai_results_job_idx UNIQUE (job_id, idx),
    CONSTRAINT ck_raa_ai_results_status CHECK (
        status IN ('completed', 'incomplete', 'low_quality', 'series_mismatch')
    ),
    -- Skor NULL atau 0..100. Bukan 0..1: engine melaporkan 0..100.
    CONSTRAINT ck_raa_ai_results_score CHECK (
        ai_score IS NULL OR (ai_score >= 0 AND ai_score <= 100)
    ),
    CONSTRAINT ck_raa_ai_results_coverage CHECK (coverage >= 0 AND coverage <= 1)
);

DROP TRIGGER IF EXISTS trg_raa_ai_results_updated_at ON remote_assessment_ai_results;
CREATE TRIGGER trg_raa_ai_results_updated_at
BEFORE UPDATE ON remote_assessment_ai_results
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Hasil AI per indikator. Satu baris per (ai_result, indicator_id).
--
-- `nilai` NULL = unobservable, dan `alasan_unobservable` WAJIB terisi pada baris
-- itu (ditegakkan CHECK). Tanpa aturan ini laporan berbunyi "tidak ada data"
-- tanpa sebab, dan tidak ada yang bisa memeriksanya.
CREATE TABLE IF NOT EXISTS remote_assessment_ai_indicators (
    id                     varchar(32)  PRIMARY KEY,
    ai_result_id           varchar(32)  NOT NULL,       -- FK remote_assessment_ai_results
    indicator_id           varchar(60)  NOT NULL,       -- mis. postur_torso_tegak
    nama                   text,
    satuan                 varchar(30),
    -- nilai NULL = tidak terukur. BUKAN 0.
    nilai                  real,
    status                 varchar(20)  NOT NULL,       -- compliant|needs_improvement|unobservable
    skor_0_1               real,
    toleransi              real,
    target                 real,
    deviation              real,
    bobot_rubrik           real,
    observability          real         NOT NULL DEFAULT 0,
    n_frames_total         integer      NOT NULL DEFAULT 0,
    n_frames_observed      integer      NOT NULL DEFAULT 0,
    alasan_unobservable    text,
    risiko_observasi       text,
    -- Temuan ber-timestamp untuk indikator ini (NULL bila tidak menyimpang).
    error_code             varchar(60),
    timestamp_start        real,
    timestamp_end          real,
    frame_start            integer,
    frame_end              integer,
    clip_ref               varchar(120),                -- rujukan segmen bukti
    rekomendasi            text,
    rekomendasi_status     varchar(30),
    created_at             timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_ai_indicators_result FOREIGN KEY (ai_result_id)
        REFERENCES remote_assessment_ai_results (id) ON DELETE CASCADE,
    CONSTRAINT uq_raa_ai_indicators UNIQUE (ai_result_id, indicator_id),
    CONSTRAINT ck_raa_ai_indicators_status CHECK (
        status IN ('compliant', 'needs_improvement', 'unobservable')
    ),
    -- Aturan inti T01: unobservable -> tanpa nilai DAN punya alasan.
    CONSTRAINT ck_raa_ai_indicators_unobservable CHECK (
        status != 'unobservable'
        OR (nilai IS NULL
            AND alasan_unobservable IS NOT NULL
            AND length(btrim(alasan_unobservable)) > 0)
    ),
    -- Kebalikannya: yang terukur tidak boleh tanpa nilai.
    CONSTRAINT ck_raa_ai_indicators_observed CHECK (
        status = 'unobservable'
        OR (nilai IS NOT NULL AND skor_0_1 IS NOT NULL)
    ),
    CONSTRAINT ck_raa_ai_indicators_observability CHECK (
        observability >= 0 AND observability <= 1
    ),
    CONSTRAINT ck_raa_ai_indicators_frames CHECK (
        n_frames_observed >= 0 AND n_frames_observed <= n_frames_total
    )
);

CREATE INDEX IF NOT EXISTS idx_raa_ai_results_job
    ON remote_assessment_ai_results (job_id, idx);
CREATE INDEX IF NOT EXISTS idx_raa_ai_indicators_result
    ON remote_assessment_ai_indicators (ai_result_id);

-- Ringkasan tingkat job: satu baris per job, ditulis saat engine selesai.
--
-- `ai_technical_score` sengaja bernama beda dari
-- `remote_assessment_movements.technical_score` supaya tidak bisa tertukar
-- dengan nilai milik asesor. Tidak ada kolom keputusan lulus/tidak lulus:
-- sistem tidak menetapkan kelulusan dari AI.
CREATE TABLE IF NOT EXISTS remote_assessment_ai_summaries (
    job_id                varchar(32)  PRIMARY KEY,
    rubric_series         varchar(30),
    rubric_version        integer,
    rubric_status         varchar(40),                  -- disahkan_instruktur|draf|tidak_ada
    status                varchar(30)  NOT NULL,
    ai_technical_score    real,                         -- NULL = tidak diterbitkan
    coverage              real         NOT NULL DEFAULT 0,
    assessment_confidence real,
    coverage_minimum      real,
    -- Penolakan yang tercatat engine: satu elemen per alasan.
    penolakan             jsonb        NOT NULL DEFAULT '[]'::jsonb,
    engine_version        varchar(30),
    -- Waktu engine berjalan; berguna saat rubrik berubah dan hasil dihitung ulang.
    computed_at           timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_ai_summaries_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    CONSTRAINT ck_raa_ai_summaries_status CHECK (
        status IN ('completed', 'incomplete', 'low_quality', 'series_mismatch')
    ),
    CONSTRAINT ck_raa_ai_summaries_score CHECK (
        ai_technical_score IS NULL
        OR (ai_technical_score >= 0 AND ai_technical_score <= 100)
    ),
    CONSTRAINT ck_raa_ai_summaries_coverage CHECK (coverage >= 0 AND coverage <= 1)
);

-- VIEW berdampingan: apa kata AI versus apa kata asesor, tanpa saling menimpa.
-- Dipakai UI dan audit supaya perbedaan keduanya eksplisit.
--
-- `asesor_technical_score` NULL berarti "belum dinilai manusia", bukan "asesor
-- memberi 0" — karena itu `scored_movements` ikut ditampilkan sebagai konteks.
CREATE OR REPLACE VIEW remote_assessment_score_comparison AS
SELECT
    j.id                                   AS job_id,
    j.application_id,
    j.user_id,
    s.status                               AS ai_status,
    s.ai_technical_score,
    s.coverage                             AS ai_coverage,
    s.coverage_minimum                     AS ai_coverage_minimum,
    s.rubric_status                        AS ai_rubric_status,
    s.computed_at                          AS ai_computed_at,
    (SELECT count(*) FROM remote_assessment_movements m WHERE m.job_id = j.id)
                                           AS total_movements,
    (SELECT count(*) FROM remote_assessment_movements m
      WHERE m.job_id = j.id AND m.boundary_source = 'VERIFIED')
                                           AS verified_movements,
    (SELECT count(*) FROM remote_assessment_movements m
      WHERE m.job_id = j.id AND m.technical_score IS NOT NULL)
                                           AS scored_movements,
    (SELECT avg(m.technical_score) FROM remote_assessment_movements m
      WHERE m.job_id = j.id AND m.technical_score IS NOT NULL)
                                           AS asesor_technical_score,
    -- Konstanta, bukan kolom: sistem tidak menetapkan kelulusan dari skor AI.
    -- Ada di view supaya klien yang membaca view tidak punya jalan untuk
    -- memperlakukan ai_technical_score sebagai keputusan akhir.
    false                                  AS ai_is_final_decision
FROM remote_assessment_jobs j
LEFT JOIN remote_assessment_ai_summaries s ON s.job_id = j.id;
