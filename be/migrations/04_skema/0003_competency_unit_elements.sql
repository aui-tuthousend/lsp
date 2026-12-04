CREATE TABLE IF NOT EXISTS competency_unit_elements (
    id                 varchar(32) PRIMARY KEY,
    competency_unit_id varchar(32) NOT NULL,
    title              varchar(255),
    sort_order         smallint    NOT NULL DEFAULT 0,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_competency_unit_elements_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_competency_unit_elements_updated_at ON competency_unit_elements;
CREATE TRIGGER trg_competency_unit_elements_updated_at
BEFORE UPDATE ON competency_unit_elements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_competency_unit_elements_unit ON competency_unit_elements (competency_unit_id, sort_order);
