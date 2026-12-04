CREATE TABLE IF NOT EXISTS competency_units (
    id                      varchar(32)  PRIMARY KEY,
    certification_schema_id varchar(32)  NOT NULL,
    code                    varchar(50)  NOT NULL,  -- mis. 'N.80PAM00.001.2' (persis dokumen resmi)
    title                   varchar(255) NOT NULL,
    sort_order              smallint     NOT NULL DEFAULT 0,
    created_at              timestamptz  NOT NULL DEFAULT now(),
    updated_at              timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_competency_units_schema_code UNIQUE (certification_schema_id, code),
    CONSTRAINT fk_competency_units_schema FOREIGN KEY (certification_schema_id)
        REFERENCES certification_schemas (id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_competency_units_updated_at ON competency_units;
CREATE TRIGGER trg_competency_units_updated_at
BEFORE UPDATE ON competency_units
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_competency_units_schema ON competency_units (certification_schema_id, sort_order);
