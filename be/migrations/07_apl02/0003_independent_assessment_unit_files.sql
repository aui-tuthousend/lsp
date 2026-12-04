-- Berkas bukti per jawaban unit (banyak baris per unit).
CREATE TABLE IF NOT EXISTS independent_assessment_unit_files (
    id                 varchar(32)  PRIMARY KEY,
    assessment_unit_id varchar(32)  NOT NULL,
    file_url           varchar(255) NOT NULL,                -- URL/object key hasil upload (R2)
    created_at         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT fk_independent_assessment_unit_files_unit FOREIGN KEY (assessment_unit_id)
        REFERENCES independent_assessment_units (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_independent_assessment_unit_files_unit ON independent_assessment_unit_files (assessment_unit_id);
