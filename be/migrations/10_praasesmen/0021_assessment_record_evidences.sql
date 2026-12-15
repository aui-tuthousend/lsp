-- Bukti per Unit Kompetensi pada FR.AK.02 (M:N unit <-> metode asesmen).
CREATE TABLE IF NOT EXISTS assessment_record_evidences (
    id                   varchar(32) PRIMARY KEY,
    assessment_record_id varchar(32) NOT NULL,
    competency_unit_id   varchar(32) NOT NULL,
    assessment_method_id varchar(32) NOT NULL,  -- FK master metode asesmen
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_record_evidences UNIQUE (assessment_record_id, competency_unit_id, assessment_method_id),
    CONSTRAINT fk_assessment_record_evidences_record FOREIGN KEY (assessment_record_id)
        REFERENCES assessment_records (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_record_evidences_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_record_evidences_method FOREIGN KEY (assessment_method_id)
        REFERENCES assessment_methods (id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_assessment_record_evidences_unit ON assessment_record_evidences (competency_unit_id);
CREATE INDEX IF NOT EXISTS idx_assessment_record_evidences_method ON assessment_record_evidences (assessment_method_id);
