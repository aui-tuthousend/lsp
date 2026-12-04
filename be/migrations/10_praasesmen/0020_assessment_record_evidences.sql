-- Bukti per Unit Kompetensi pada FR.AK.02 (M:N unit <-> metode bukti).
-- Metode memakai nilai enum evidence_option.
CREATE TABLE IF NOT EXISTS assessment_record_evidences (
    id                   varchar(32)     PRIMARY KEY,
    assessment_record_id varchar(32)     NOT NULL,
    competency_unit_id   varchar(32)     NOT NULL,
    evidence_method      evidence_option NOT NULL,
    created_at           timestamptz     NOT NULL DEFAULT now(),
    updated_at           timestamptz     NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_record_evidences UNIQUE (assessment_record_id, competency_unit_id, evidence_method),
    CONSTRAINT fk_assessment_record_evidences_record FOREIGN KEY (assessment_record_id)
        REFERENCES assessment_records (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_record_evidences_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_assessment_record_evidences_unit ON assessment_record_evidences (competency_unit_id);
