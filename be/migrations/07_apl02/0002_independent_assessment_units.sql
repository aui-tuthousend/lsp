-- Jawaban asesi per unit kompetensi (kerangka digenerate dari unit milik skema).
CREATE TABLE IF NOT EXISTS independent_assessment_units (
    id                 varchar(32) PRIMARY KEY,
    assessment_id      varchar(32) NOT NULL,
    competency_unit_id varchar(32) NOT NULL,
    is_competent       boolean,                              -- pernyataan mandiri asesi (null = belum dijawab)
    asesor_is_verified boolean,                              -- apakah asesor sudah verifikasi (null = belum)
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_independent_assessment_units UNIQUE (assessment_id, competency_unit_id),
    CONSTRAINT fk_independent_assessment_units_assessment FOREIGN KEY (assessment_id)
        REFERENCES independent_assessments (id) ON DELETE CASCADE,
    CONSTRAINT fk_independent_assessment_units_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_independent_assessment_units_updated_at ON independent_assessment_units;
CREATE TRIGGER trg_independent_assessment_units_updated_at
BEFORE UPDATE ON independent_assessment_units
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_independent_assessment_units_assessment ON independent_assessment_units (assessment_id);
