-- Data sertifikasi: skema yang dipilih + tujuan asesmen (1:1 ke permohonan).
CREATE TABLE IF NOT EXISTS certification_application_data (
    id                      varchar(32)        PRIMARY KEY,
    application_id          varchar(32)        NOT NULL,
    certification_schema_id varchar(32)        NOT NULL,
    purpose                 assessment_purpose NOT NULL,
    created_at              timestamptz        NOT NULL DEFAULT now(),
    updated_at              timestamptz        NOT NULL DEFAULT now(),
    CONSTRAINT uq_certification_application_data_application UNIQUE (application_id),
    CONSTRAINT fk_certification_application_data_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_certification_application_data_schema FOREIGN KEY (certification_schema_id)
        REFERENCES certification_schemas (id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_certification_application_data_updated_at ON certification_application_data;
CREATE TRIGGER trg_certification_application_data_updated_at
BEFORE UPDATE ON certification_application_data
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
