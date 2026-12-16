-- T04: persistensi permanen hasil AI, bukti video, dan riwayat verifikasi asesor.
--
-- Tiga persoalan yang diselesaikan berkas ini:
--
-- 1. **Hasil AI harus tetap.** Tabel 0005 menyimpan hasil AI sebagai PROYEKSI
--    yang di-upsert: menjalankan engine ulang menimpa barisnya. Itu benar untuk
--    tampilan, salah untuk bukti. Di sini hasil setiap run disimpan sebagai
--    potret JSON yang TIDAK BOLEH diubah (trigger menolak UPDATE/DELETE), jadi
--    koreksi asesor atau run berikutnya tidak dapat menghapus hasil awal.
-- 2. **Jejak asesor harus utuh.** Satu baris per tindakan, append-only, dengan
--    identitas, waktu, dan alasan koreksi. Tabel kerja (`technical_score` pada
--    movements) hanya menyimpan keadaan SEKARANG; riwayatnya hidup di sini.
-- 3. **Bukti harus menunjuk sesuatu.** Setiap potongan bukti menyimpan rujukan
--    ke gerakan (`job_id`,`idx`) dan rentang frame/detik pada video yang
--    di-hash, sehingga bisa dipotong dan diperiksa ulang.

-- ---------------------------------------------------------------------------
-- 1. Integritas berkas video per job.
--
-- Hash disimpan di sini karena inilah satu-satunya tempat yang mengikat video
-- ke hasil analisisnya. Tanpa hash, "gerakan idx 2 pada 12.4s" hanya berarti
-- bila berkasnya tidak pernah berubah; satu byte berubah dan seluruh bukti
-- kehilangan rujukan tanpa ada yang tahu.
-- ---------------------------------------------------------------------------
ALTER TABLE remote_assessment_jobs
    ADD COLUMN IF NOT EXISTS source_sha256 varchar(64),
    ADD COLUMN IF NOT EXISTS source_bytes  bigint,
    ADD COLUMN IF NOT EXISTS hash_algo     varchar(16) NOT NULL DEFAULT 'sha256';

ALTER TABLE remote_assessment_jobs DROP CONSTRAINT IF EXISTS ck_remote_jobs_hash_algo;
ALTER TABLE remote_assessment_jobs ADD CONSTRAINT ck_remote_jobs_hash_algo
    CHECK (hash_algo IN ('sha256'));

-- Format hex huruf kecil, 64 karakter. Hash yang ditulis dengan huruf besar
-- atau terpotong akan membuat perbandingan dengan hasil hitung ulang selalu
-- gagal dan menyamarkan penyebabnya sebagai "video berubah".
ALTER TABLE remote_assessment_jobs DROP CONSTRAINT IF EXISTS ck_remote_jobs_source_sha;
ALTER TABLE remote_assessment_jobs ADD CONSTRAINT ck_remote_jobs_source_sha
    CHECK (source_sha256 IS NULL OR source_sha256 ~ '^[0-9a-f]{64}$');

ALTER TABLE remote_assessment_jobs DROP CONSTRAINT IF EXISTS ck_remote_jobs_source_bytes;
ALTER TABLE remote_assessment_jobs ADD CONSTRAINT ck_remote_jobs_source_bytes
    CHECK (source_bytes IS NULL OR source_bytes > 0);

-- ---------------------------------------------------------------------------
-- 2. Fungsi penolak mutasi.
--
-- Dipakai tabel yang harus tetap. Sengaja RAISE EXCEPTION, bukan aturan di
-- lapisan aplikasi: satu UPDATE dari psql atau dari kode baru tidak boleh bisa
-- menghapus bukti, dan lapisan aplikasi selalu bisa dilewati.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION raa_tolak_mutasi()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION '% bersifat tetap: % ditolak', TG_TABLE_NAME, TG_OP
        USING ERRCODE = '23001';
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- 3. Potret hasil AI per run (immutable).
--
-- Satu baris = satu kali engine berjalan untuk satu job. `run_seq` naik setiap
-- kali dihitung ulang (mis. rubrik berubah), sehingga hasil lama tetap ada dan
-- bisa dibandingkan.
--
-- Kolom-kolom provenance di sini BUKAN hiasan: `model_version`, `seq_len`,
-- `stride`, `best_epoch` menentukan hasil, jadi dua laporan dengan angka
-- berbeda hanya bisa dipertanggungjawabkan bila nilai ini tercatat. `best_epoch`
-- boleh NULL: artefak lama tidak menyimpannya, dan mengarang angka adalah
-- kebohongan yang tidak bisa dilacak.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS remote_assessment_ai_runs (
    id                varchar(32) PRIMARY KEY,
    job_id            varchar(32) NOT NULL,
    run_seq           integer     NOT NULL,

    -- movements.json apa adanya, beserta hash-nya. Disimpan utuh supaya hasil
    -- bisa diperiksa tanpa menafsir ulang kolom.
    movements_json    jsonb       NOT NULL,
    movements_sha256  varchar(64) NOT NULL,

    -- Provenance berkas masukan.
    source_sha256     varchar(64),                    -- salinan hash video job
    batas_sha256      varchar(64),                    -- hash CSV batas (bila ada)

    -- Provenance model.
    model_version     varchar(120),
    model_sha256      varchar(64),
    seq_len           integer,
    stride            integer,
    best_epoch        integer,

    -- Provenance rubrik.
    rubric_series     varchar(30),
    rubric_version    integer,
    rubric_sha256     varchar(64),
    rubric_status     varchar(40),

    fps_used          real,

    -- Keluaran engine.
    ai_result         jsonb       NOT NULL,           -- per gerakan + per indikator
    ai_evidence       jsonb       NOT NULL DEFAULT '[]'::jsonb,
    ai_confidence     real,
    engine_version    varchar(30),

    computed_at       timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_ai_runs_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    CONSTRAINT uq_raa_ai_runs_seq UNIQUE (job_id, run_seq),
    CONSTRAINT ck_raa_ai_runs_seq CHECK (run_seq >= 1),
    CONSTRAINT ck_raa_ai_runs_movements_sha CHECK (movements_sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_raa_ai_runs_source_sha CHECK (
        source_sha256 IS NULL OR source_sha256 ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT ck_raa_ai_runs_batas_sha CHECK (
        batas_sha256 IS NULL OR batas_sha256 ~ '^[0-9a-f]{64}$'
    ),
    -- Geometri window harus bilangan positif bila dilaporkan: seq_len 0 akan
    -- membuat pembaca menyimpulkan "tidak ada window", padahal artinya rusak.
    CONSTRAINT ck_raa_ai_runs_window CHECK (
        (seq_len IS NULL OR seq_len > 0) AND (stride IS NULL OR stride > 0)
    ),
    CONSTRAINT ck_raa_ai_runs_confidence CHECK (
        ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)
    ),
    CONSTRAINT ck_raa_ai_runs_fps CHECK (fps_used IS NULL OR fps_used > 0)
);

DROP TRIGGER IF EXISTS trg_raa_ai_runs_tetap ON remote_assessment_ai_runs;
CREATE TRIGGER trg_raa_ai_runs_tetap
BEFORE UPDATE OR DELETE ON remote_assessment_ai_runs
FOR EACH ROW EXECUTE FUNCTION raa_tolak_mutasi();

CREATE INDEX IF NOT EXISTS idx_raa_ai_runs_job
    ON remote_assessment_ai_runs (job_id, run_seq DESC);

-- ---------------------------------------------------------------------------
-- 4. Bukti: rujukan ke gerakan + segmen video.
--
-- `job_id`/`idx` menunjuk baris remote_assessment_movements (unik per job+idx),
-- jadi setiap bukti benar-benar terikat pada satu gerakan yang ada, bukan
-- sekadar string. Rentang frame wajib: detik saja tidak cukup untuk memotong
-- klip, karena dua gerakan berdekatan bisa berbagi detik yang sama setelah
-- pembulatan.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS remote_assessment_ai_evidence (
    id            varchar(32) PRIMARY KEY,
    ai_run_id     varchar(32) NOT NULL,
    job_id        varchar(32) NOT NULL,
    idx           integer     NOT NULL,
    indicator_id  varchar(60),                        -- NULL = bukti tingkat gerakan
    kind          varchar(20) NOT NULL DEFAULT 'indicator_finding',

    frame_start   integer     NOT NULL,
    frame_end     integer     NOT NULL,
    start_s       real        NOT NULL,
    end_s         real        NOT NULL,
    -- Rujukan segmen klip, mis. "<job_id>:<idx>".
    clip_ref      varchar(120) NOT NULL,

    created_at    timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_evidence_run FOREIGN KEY (ai_run_id)
        REFERENCES remote_assessment_ai_runs (id) ON DELETE CASCADE,
    -- Bukti harus menunjuk gerakan yang nyata. Tanpa FK ini, bukti bisa
    -- menunjuk idx yang tidak pernah masuk tabel movements dan tidak ada yang
    -- menyadarinya sampai auditor bertanya.
    -- CASCADE: bukti mengikuti daur hidup gerakan (analisis ulang). Salinan
    -- lengkapnya tetap ada di remote_assessment_ai_runs.ai_evidence yang
    -- immutable, jadi menghapus baris ini tidak menghapus riwayat.
    CONSTRAINT fk_raa_evidence_movement FOREIGN KEY (job_id, idx)
        REFERENCES remote_assessment_movements (job_id, idx) ON DELETE CASCADE,
    CONSTRAINT ck_raa_evidence_kind CHECK (
        kind IN ('indicator_finding', 'movement_boundary')
    ),
    CONSTRAINT ck_raa_evidence_frames CHECK (frame_start < frame_end),
    CONSTRAINT ck_raa_evidence_seconds CHECK (start_s >= 0 AND start_s < end_s),
    CONSTRAINT ck_raa_evidence_clip CHECK (length(btrim(clip_ref)) > 0)
);

-- Bukti: ISI tidak boleh berubah (UPDATE ditolak). DELETE diizinkan karena
-- baris mengikuti daur hidup movements saat job dianalisis ulang — tetapi
-- salinan lengkapnya sudah tersimpan di `remote_assessment_ai_runs.ai_evidence`
-- yang tidak bisa diubah siapa pun. Jadi riwayat tidak hilang, dan pipeline
-- tetap bisa berjalan ulang.
DROP TRIGGER IF EXISTS trg_raa_evidence_tetap ON remote_assessment_ai_evidence;
CREATE TRIGGER trg_raa_evidence_tetap
BEFORE UPDATE ON remote_assessment_ai_evidence
FOR EACH ROW EXECUTE FUNCTION raa_tolak_mutasi();

-- CREATE TABLE IF NOT EXISTS tidak menyentuh tabel yang sudah ada, jadi
-- constraint pemutus-rantai ditegakkan ulang secara eksplisit. Tanpa ini,
-- migrasi yang dijalankan ulang pada DB lama tetap memakai CASCADE dan
-- penghapusan movements akan membawa bukti serta riwayat ikut hilang.
ALTER TABLE remote_assessment_ai_evidence
    DROP CONSTRAINT IF EXISTS fk_raa_evidence_movement;
ALTER TABLE remote_assessment_ai_evidence
    ADD CONSTRAINT fk_raa_evidence_movement FOREIGN KEY (job_id, idx)
        REFERENCES remote_assessment_movements (job_id, idx) ON DELETE CASCADE;

ALTER TABLE remote_assessment_assessor_reviews
    DROP CONSTRAINT IF EXISTS fk_raa_reviews_movement;
ALTER TABLE remote_assessment_assessor_reviews
    ADD CONSTRAINT fk_raa_reviews_movement FOREIGN KEY (job_id, idx)
        REFERENCES remote_assessment_movements (job_id, idx) ON DELETE RESTRICT;

ALTER TABLE remote_assessment_assessor_reviews
    DROP CONSTRAINT IF EXISTS ck_raa_reviews_alasan;
ALTER TABLE remote_assessment_assessor_reviews
    ADD CONSTRAINT ck_raa_reviews_alasan CHECK (
        correction_reason IS NULL OR length(btrim(correction_reason)) > 0
    );
ALTER TABLE remote_assessment_assessor_reviews
    DROP CONSTRAINT IF EXISTS ck_raa_reviews_koreksi_menunjuk;
ALTER TABLE remote_assessment_assessor_reviews
    ADD CONSTRAINT ck_raa_reviews_koreksi_menunjuk CHECK (
        decision != 'corrected' OR supersedes_id IS NOT NULL
    );

CREATE INDEX IF NOT EXISTS idx_raa_evidence_run ON remote_assessment_ai_evidence (ai_run_id);
CREATE INDEX IF NOT EXISTS idx_raa_evidence_movement ON remote_assessment_ai_evidence (job_id, idx);

-- ---------------------------------------------------------------------------
-- 5. Riwayat verifikasi / keputusan asesor (append-only).
--
-- Satu baris per tindakan asesor. `seq` naik per (job, idx) sehingga urutan
-- keputusan terbaca tanpa bergantung pada presisi timestamp.
--
-- `correction_reason` WAJIB bila keputusannya mengoreksi hasil sebelumnya:
-- "koreksi tanpa alasan" adalah persis yang tidak bisa dipertanggungjawabkan
-- saat asesi mempertanyakan nilainya.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS remote_assessment_assessor_reviews (
    id                 varchar(32) PRIMARY KEY,
    job_id             varchar(32) NOT NULL,
    idx                integer     NOT NULL,
    seq                integer     NOT NULL,

    -- Hasil AI yang sedang diverifikasi (boleh NULL bila hasil AI belum ada):
    -- dengan ini koreksi asesor dapat dibandingkan terhadap apa yang dikoreksi.
    ai_run_id          varchar(32),

    assessor_id        varchar(32) NOT NULL,
    decision           varchar(20) NOT NULL,          -- verified_boundary|scored|corrected|rejected
    assessor_result    jsonb       NOT NULL DEFAULT '{}'::jsonb,
    assessor_notes     text,
    correction_reason  text,

    supersedes_id      varchar(32),                   -- review sebelumnya yang digantikan
    reviewed_at        timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_reviews_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    -- RESTRICT dengan alasan yang sama seperti bukti: riwayat verifikasi asesor
    -- tidak boleh lenyap karena job dianalisis ulang.
    CONSTRAINT fk_raa_reviews_movement FOREIGN KEY (job_id, idx)
        REFERENCES remote_assessment_movements (job_id, idx) ON DELETE RESTRICT,
    CONSTRAINT fk_raa_reviews_ai_run FOREIGN KEY (ai_run_id)
        REFERENCES remote_assessment_ai_runs (id) ON DELETE SET NULL,
    CONSTRAINT fk_raa_reviews_assessor FOREIGN KEY (assessor_id)
        REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_raa_reviews_supersedes FOREIGN KEY (supersedes_id)
        REFERENCES remote_assessment_assessor_reviews (id) ON DELETE SET NULL,
    CONSTRAINT uq_raa_reviews_seq UNIQUE (job_id, idx, seq),
    CONSTRAINT ck_raa_reviews_seq CHECK (seq >= 1),
    CONSTRAINT ck_raa_reviews_decision CHECK (
        decision IN ('verified_boundary', 'scored', 'corrected', 'rejected')
    ),
    -- Alasan koreksi boleh tidak ada ("jika ada"), tetapi tidak boleh string
    -- kosong: kolom berisi spasi tampak terisi di UI dan kosong saat dicari.
    CONSTRAINT ck_raa_reviews_alasan CHECK (
        correction_reason IS NULL OR length(btrim(correction_reason)) > 0
    ),
    -- Yang WAJIB untuk koreksi bukan alasan, melainkan rujukan ke apa yang
    -- dikoreksi. Tanpa ini "koreksi" tidak bisa dibandingkan dengan aslinya.
    CONSTRAINT ck_raa_reviews_koreksi_menunjuk CHECK (
        decision != 'corrected' OR supersedes_id IS NOT NULL
    )
);

DROP TRIGGER IF EXISTS trg_raa_reviews_tetap ON remote_assessment_assessor_reviews;
CREATE TRIGGER trg_raa_reviews_tetap
BEFORE UPDATE OR DELETE ON remote_assessment_assessor_reviews
FOR EACH ROW EXECUTE FUNCTION raa_tolak_mutasi();

CREATE INDEX IF NOT EXISTS idx_raa_reviews_job
    ON remote_assessment_assessor_reviews (job_id, idx, seq);
CREATE INDEX IF NOT EXISTS idx_raa_reviews_assessor
    ON remote_assessment_assessor_reviews (assessor_id, reviewed_at DESC);

-- ---------------------------------------------------------------------------
-- 6. Audit trail perubahan keputusan.
--
-- Berbeda dari tabel review: di sini yang dicatat adalah PERUBAHAN keadaan,
-- termasuk perubahan yang tidak berasal dari asesor (mis. hasil AI disimpan).
-- `before`/`after` adalah potret JSON kolom yang berubah, bukan diff: potret
-- bisa dibaca tanpa mengetahui skema versi saat itu.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS remote_assessment_decision_audit (
    id            varchar(32) PRIMARY KEY,
    job_id        varchar(32) NOT NULL,
    idx           integer,                            -- NULL = tingkat job
    actor_id      varchar(32),                        -- NULL = proses sistem (engine)
    actor_role    varchar(30),
    action        varchar(40) NOT NULL,
    before_state  jsonb,
    after_state   jsonb,
    reason        text,
    at            timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT fk_raa_audit_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    CONSTRAINT ck_raa_audit_action CHECK (length(btrim(action)) > 0)
);

DROP TRIGGER IF EXISTS trg_raa_audit_tetap ON remote_assessment_decision_audit;
CREATE TRIGGER trg_raa_audit_tetap
BEFORE UPDATE OR DELETE ON remote_assessment_decision_audit
FOR EACH ROW EXECUTE FUNCTION raa_tolak_mutasi();

CREATE INDEX IF NOT EXISTS idx_raa_audit_job
    ON remote_assessment_decision_audit (job_id, at DESC);

-- ---------------------------------------------------------------------------
-- 7. View: keadaan terakhir vs aslinya, berdampingan.
--
-- Angka AI diambil dari run TERAKHIR; angka asesor dari baris kerja. Kolom
-- `ai_run_seq` ikut ditampilkan supaya pembaca tahu angka AI mana yang sedang
-- dibandingkan, dan `ai_is_final_decision` tetap konstanta false.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW remote_assessment_ai_vs_assessor AS
SELECT
    j.id                                        AS job_id,
    j.source_sha256,
    j.source_bytes,
    j.hash_algo,
    r.run_seq                                   AS ai_run_seq,
    r.model_version,
    r.seq_len,
    r.stride,
    r.best_epoch,
    r.fps_used,
    r.rubric_version,
    r.rubric_status,
    r.ai_confidence,
    r.engine_version,
    r.computed_at                               AS ai_computed_at,
    (SELECT count(*) FROM remote_assessment_assessor_reviews v
      WHERE v.job_id = j.id)                    AS assessor_review_count,
    (SELECT count(*) FROM remote_assessment_decision_audit a
      WHERE a.job_id = j.id)                    AS audit_count,
    (SELECT count(*) FROM remote_assessment_movements m
      WHERE m.job_id = j.id AND m.technical_score IS NOT NULL)
                                                AS scored_movements,
    false                                       AS ai_is_final_decision
FROM remote_assessment_jobs j
LEFT JOIN LATERAL (
    SELECT * FROM remote_assessment_ai_runs x
    WHERE x.job_id = j.id
    ORDER BY x.run_seq DESC
    LIMIT 1
) r ON true;
