-- FR.AK.01 bagian Persetujuan Asesmen & Kerahasiaan.
CREATE TABLE IF NOT EXISTS assessment_agreements (
    id                  varchar(32)  PRIMARY KEY,
    application_id      varchar(32)  NOT NULL,
    code                varchar(50)  NOT NULL,
    evidence_options    evidence_option[],                  -- multi-pilih (min. 1)
    implementation_date date,                          -- tanggal pelaksanaan
    implementation_time time,                          -- waktu pelaksanaan
    zoom_link           varchar(255),
    zoom_date           date,
    zoom_time           varchar(5),                    -- jam pertemuan 'HH:MM'
    statements          boolean[],                     -- 3 pernyataan tetap
    status              form_status  NOT NULL DEFAULT 'DRAFT',
    submitted_at        timestamptz,
    processed_by        varchar(32),
    processed_at        timestamptz,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_agreements_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_agreements_code        UNIQUE (code),
    CONSTRAINT fk_assessment_agreements_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_agreements_processor   FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_assessment_agreements_updated_at ON assessment_agreements;
CREATE TRIGGER trg_assessment_agreements_updated_at
BEFORE UPDATE ON assessment_agreements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_assessment_agreements_status ON assessment_agreements (status);
