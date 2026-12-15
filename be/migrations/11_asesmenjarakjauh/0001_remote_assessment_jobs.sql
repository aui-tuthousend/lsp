-- Job analisis gerakan untuk asesmen jarak jauh (observasi demonstrasi terkomputerisasi).
-- Asesi mengunggah video latihan ke R2; backend menyimpan object_key saja (pola B).
-- Worker mengunduh dari R2, mengirim multipart ke server Alumada, menyimpan movements.
CREATE TABLE IF NOT EXISTS remote_assessment_jobs (
    id              varchar(32)  PRIMARY KEY,
    application_id  varchar(32)  NOT NULL,            -- FK certification_applications
    user_id         varchar(32)  NOT NULL,            -- asesi pemilik (uploader)
    object_key      varchar(500) NOT NULL,            -- path R2 video (presigned PUT)
    declared_series varchar(30) NOT NULL DEFAULT 'seri1',  -- seri latihan tongkat
    segmentation_mode varchar(15) NOT NULL DEFAULT 'propose',  -- off|propose|manual
    batas_object_key varchar(500),                    -- optional: CSV batas dari asesor
    status          remote_job_status NOT NULL DEFAULT 'PENDING',
    -- Hasil deklarasi series (cocok/tidak) dan label dominan dari Alumada
    declaration_status varchar(30),                  -- match|mismatch|ambiguous|null
    dominant_label  varchar(30),
    segmentation_status varchar(40),                  -- segmentation_unverified|segmentation_verified|segmentation_failed
    -- Error bila FAILED
    error_message   text,
    -- Video metadata
    video_duration_s real,
    fps             real,
    -- Timestamps
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    processing_started_at timestamptz,
    completed_at    timestamptz,

    CONSTRAINT fk_remote_jobs_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_remote_jobs_user FOREIGN KEY (user_id)
        REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_remote_jobs_segmentation CHECK (segmentation_mode IN ('off', 'propose', 'manual')),
    CONSTRAINT ck_remote_jobs_batas CHECK (
        segmentation_mode != 'manual' OR batas_object_key IS NOT NULL
    )
);

DROP TRIGGER IF EXISTS trg_remote_assessment_jobs_updated_at ON remote_assessment_jobs;
CREATE TRIGGER trg_remote_assessment_jobs_updated_at
BEFORE UPDATE ON remote_assessment_jobs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_remote_jobs_application ON remote_assessment_jobs (application_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_remote_jobs_status ON remote_assessment_jobs (status, created_at) WHERE status IN ('PENDING', 'PROCESSING');

-- View untuk worker: job yang siap diproses. PENDING diurutkan created_at
-- (FIFO) sehingga worker cukup SELECT ... FOR UPDATE SKIP LOCKED dari sini.
CREATE OR REPLACE VIEW remote_jobs_pending AS
    SELECT id, application_id, user_id, object_key, declared_series,
           segmentation_mode, batas_object_key, created_at
    FROM remote_assessment_jobs
    WHERE status = 'PENDING'
    ORDER BY created_at ASC;
