-- FR.MAPA.01 - Merencanakan Aktivitas dan Proses Asesmen (Assessment Plan)
-- Disusun ASESOR, menandatangani berpasangan (Asesor + Asesi).
-- Ini "rencana asesmen": tiap unit kompetensi dipetakan ke metode & instrumen.
CREATE TABLE IF NOT EXISTS assessment_plans (
    id                        varchar(32)  PRIMARY KEY,
    application_id            varchar(32)  NOT NULL,
    code                      varchar(50)  NOT NULL,           -- mis. MAPA01-YYYYMMDD-XXXXXX
    prepared_by               varchar(32)  NOT NULL,           -- Asesor penyusun
    note                      text,
    status                    form_status  NOT NULL DEFAULT 'DRAFT',
    submitted_at              timestamptz,
    processed_by              varchar(32),
    processed_at              timestamptz,
    created_at                timestamptz  NOT NULL DEFAULT now(),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_plans_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_plans_code        UNIQUE (code),
    CONSTRAINT fk_assessment_plans_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_plans_preparer FOREIGN KEY (prepared_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_plans_processor FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
);
