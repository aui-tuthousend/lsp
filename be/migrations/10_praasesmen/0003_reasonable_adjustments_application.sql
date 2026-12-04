-- FR.AK.07 - Ceklis Penyesuaian yang Wajar dan Beralasan (Reasonable Adjustment)
-- Menilai apakah Asesi punya keterbatasan & penyesuaian apa yang diberikan.
CREATE TABLE IF NOT EXISTS reasonable_adjustments_application (
    id                             varchar(32) PRIMARY KEY,
    application_id                 varchar(32) NOT NULL,
    code                           varchar(50) NOT NULL,
    has_limitation                 boolean,                          -- kesimpulan
    note                           text,
    -- Bagian B: penyesuaian rencana asesmen.
    -- Metode & instrumen TIDAK disimpan di sini -> rujuk assessment_plan_units (MAPA.01).
    answers                        boolean[],                        -- [pertanyaan 1, pertanyaan 2] Ya/Tidak
    industry_standard_reference    text,                             -- keputusan pertanyaan 1
    sop_reference                  text,
    technical_regulation_reference text,
    status                         form_status NOT NULL DEFAULT 'DRAFT',
    submitted_at                   timestamptz,
    processed_by                   varchar(32),
    processed_at                   timestamptz,
    created_at                     timestamptz NOT NULL DEFAULT now(),
    updated_at                     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustments_application           UNIQUE (application_id),
    CONSTRAINT uq_reasonable_adjustments_application_code      UNIQUE (code),
    CONSTRAINT fk_reasonable_adjustments_application           FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustments_application_processor FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL
);
