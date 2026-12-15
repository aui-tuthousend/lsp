-- Gerakan hasil analisis Alumada untuk satu job asesmen jarak jauh.
-- Satu job punya N movements (gerakan + non-gerakan). Segmen non-gerakan
-- (persiapan/transisi/penutupan) tidak boleh menghasilkan skor teknik.
CREATE TABLE IF NOT EXISTS remote_assessment_movements (
    id               varchar(32)  PRIMARY KEY,
    job_id           varchar(32)  NOT NULL,           -- FK remote_assessment_jobs
    idx              integer      NOT NULL,           -- urutan 0..N-1 (dari Alumada)
    movement_id      varchar(30),                     -- label gerakan (mis. s1_g1)
    kind             movement_kind NOT NULL DEFAULT 'GERAKAN',
    start_frame      integer      NOT NULL,
    end_frame        integer      NOT NULL,
    start_s          real         NOT NULL,           -- detik pada fps video
    end_s            real         NOT NULL,
    -- Batas yang bisa diverifikasi manusia
    boundary_source  boundary_source NOT NULL DEFAULT 'PROPOSED',
    boundary_confidence boundary_confidence,
    boundary_note    text,
    -- Observability = proporsi frame segmen yang landmark-nya ber-visibility >= 0.5
    -- NULL bila segmen terlalu pendek (edge_margin_f < 3) = "tidak terukur", BUKAN 0
    observability    real,
    edge_margin_f    real,
    -- Verifikasi asesor
    verified_by      varchar(32),                     -- FK users (asesor)
    verified_at      timestamptz,
    -- Skor teknik hanya terisi bila boundary_source = VERIFIED
    technical_score  real,
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT fk_remote_movements_job FOREIGN KEY (job_id)
        REFERENCES remote_assessment_jobs (id) ON DELETE CASCADE,
    CONSTRAINT fk_remote_movements_verifier FOREIGN KEY (verified_by)
        REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT uq_remote_movements_job_idx UNIQUE (job_id, idx),
    CONSTRAINT ck_remote_movements_start_end CHECK (start_frame < end_frame),
    CONSTRAINT ck_remote_movements_observability CHECK (
        observability IS NULL OR (observability >= 0 AND observability <= 1)
    ),
    CONSTRAINT ck_remote_movements_verified CHECK (
        boundary_source = 'PROPOSED' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
    ),
    -- Skor teknik hanya boleh ada bila batas sudah VERIFIED (aturan keras Alumada)
    CONSTRAINT ck_remote_movements_score CHECK (
        technical_score IS NULL OR boundary_source = 'VERIFIED'
    )
);

DROP TRIGGER IF EXISTS trg_remote_assessment_movements_updated_at ON remote_assessment_movements;
CREATE TRIGGER trg_remote_assessment_movements_updated_at
BEFORE UPDATE ON remote_assessment_movements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_remote_movements_job ON remote_assessment_movements (job_id, idx);
CREATE INDEX IF NOT EXISTS idx_remote_movements_verified ON remote_assessment_movements (verified_by);