-- FR.AK.01 bagian Pra-Asesmen.
CREATE TABLE IF NOT EXISTS pre_assessments (
    id             varchar(32)  PRIMARY KEY,          -- short uuid, digenerate di Go
    application_id varchar(32)  NOT NULL,             -- permohonan APL-01 terkait
    code           varchar(50)  NOT NULL,             -- kode form, mis. 'FR.AK.01-2025-0001'
    zoom_link      varchar(255),                      -- link pertemuan (dikirim asesor)
    zoom_date      date,                              -- jadwal pertemuan
    checklist      text[] NOT NULL DEFAULT '{}',      -- 8 item ceklis tetap
    status         form_status  NOT NULL DEFAULT 'DRAFT',
    submitted_at   timestamptz,                       -- saat asesor mengajukan
    processed_by   varchar(32),                       -- asesor pemroses
    processed_at   timestamptz,

    validated_by    varchar(32),   -- validator yang memutuskan
    validated_at    timestamptz,   -- waktu keputusan
    validation_note text,          -- catatan keputusan
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_pre_assessments_application UNIQUE (application_id),
    CONSTRAINT uq_pre_assessments_code        UNIQUE (code),
    CONSTRAINT fk_pre_assessments_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_pre_assessments_processor   FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_pre_assessments_validator FOREIGN KEY (validated_by)
        REFERENCES users (id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_pre_assessments_updated_at ON pre_assessments;
CREATE TRIGGER trg_pre_assessments_updated_at
BEFORE UPDATE ON pre_assessments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_pre_assessments_status ON pre_assessments (status);
