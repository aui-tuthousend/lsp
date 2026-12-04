-- FR-APL-02: Asesmen Mandiri (self-assessment).
--
-- Asesmen mandiri bersifat 1:1 dengan permohonan dan dibuat "lazy" saat asesi
-- pertama kali membuka laman APL-02 (setelah permohonan berstatus SUBMITTED).
CREATE TABLE IF NOT EXISTS independent_assessments (
    id               varchar(32)                  PRIMARY KEY,  -- short uuid, digenerate di Go
    application_id   varchar(32)                  NOT NULL,     -- permohonan APL-01 terkait
    code             varchar(50)                  NOT NULL,     -- kode asesmen, mis. 'APL02-2025-0001'
    status           independent_assessment_status NOT NULL DEFAULT 'DRAFT',
    asesor_note      text,                                       -- catatan tinjauan asesor
    is_recommended   boolean,                                    -- rekomendasi asesor (true=RECOMMENDED)
    submitted_at     timestamptz,                                -- saat asesi submit APL-02
    reviewed_by      varchar(32),                                -- asesor peninjau
    reviewed_at      timestamptz,
    created_at       timestamptz                  NOT NULL DEFAULT now(),
    updated_at       timestamptz                  NOT NULL DEFAULT now(),
    CONSTRAINT uq_independent_assessments_application UNIQUE (application_id),
    CONSTRAINT uq_independent_assessments_code        UNIQUE (code),
    CONSTRAINT fk_independent_assessments_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_independent_assessments_reviewer    FOREIGN KEY (reviewed_by)
        REFERENCES users (id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_independent_assessments_updated_at ON independent_assessments;
CREATE TRIGGER trg_independent_assessments_updated_at
BEFORE UPDATE ON independent_assessments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_independent_assessments_status ON independent_assessments (status);
