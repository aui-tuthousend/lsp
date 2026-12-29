-- FR-APL-02: penilaian asesor per KUK (Kriteria Unjuk Kerja) dengan skor 1–5.
--
-- Satu baris per (asesmen, KUK). Skor `null` = belum dinilai. Diisi oleh asesor
-- saat meninjau asesmen mandiri; dari sisi klien dikirim sekaligus (batch) agar
-- hanya satu permintaan untuk banyak penilaian.
CREATE TABLE IF NOT EXISTS independent_assessment_criteria_scores (
    id                          varchar(32) PRIMARY KEY,   -- short uuid, digenerate di Go
    assessment_id               varchar(32) NOT NULL,
    competency_unit_criteria_id varchar(32) NOT NULL,      -- KUK yang dinilai
    score                       smallint,                  -- 1..5 (null = belum dinilai)
    created_at                  timestamptz NOT NULL DEFAULT now(),
    updated_at                  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_independent_assessment_criteria_scores UNIQUE (assessment_id, competency_unit_criteria_id),
    CONSTRAINT fk_independent_assessment_criteria_scores_assessment FOREIGN KEY (assessment_id)
        REFERENCES independent_assessments (id) ON DELETE CASCADE,
    CONSTRAINT fk_independent_assessment_criteria_scores_criteria FOREIGN KEY (competency_unit_criteria_id)
        REFERENCES competency_unit_criteria (id) ON DELETE RESTRICT,
    CONSTRAINT ck_independent_assessment_criteria_scores_score CHECK (score IS NULL OR (score >= 1 AND score <= 5))
);

DROP TRIGGER IF EXISTS trg_independent_assessment_criteria_scores_updated_at ON independent_assessment_criteria_scores;
CREATE TRIGGER trg_independent_assessment_criteria_scores_updated_at
BEFORE UPDATE ON independent_assessment_criteria_scores
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_independent_assessment_criteria_scores_assessment ON independent_assessment_criteria_scores (assessment_id);
