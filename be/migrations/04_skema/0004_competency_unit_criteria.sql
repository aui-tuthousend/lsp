CREATE TABLE IF NOT EXISTS competency_unit_criteria (
    id                         varchar(32) PRIMARY KEY,
    competency_unit_element_id varchar(32) NOT NULL,
    content                    text        NOT NULL,   -- teks kriteria unjuk kerja (KUK)
    sort_order                 smallint    NOT NULL DEFAULT 0,
    created_at                 timestamptz NOT NULL DEFAULT now(),
    updated_at                 timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_competency_unit_criteria_element FOREIGN KEY (competency_unit_element_id)
        REFERENCES competency_unit_elements (id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_competency_unit_criteria_updated_at ON competency_unit_criteria;
CREATE TRIGGER trg_competency_unit_criteria_updated_at
BEFORE UPDATE ON competency_unit_criteria
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_competency_unit_criteria_element ON competency_unit_criteria (competency_unit_element_id, sort_order);
