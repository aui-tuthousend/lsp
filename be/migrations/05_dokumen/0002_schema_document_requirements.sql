-- Dokumen wajib per skema (inilah penentu "dokumen relevan" APL.02).
CREATE TABLE IF NOT EXISTS schema_document_requirements (
    id                      varchar(32) PRIMARY KEY,          -- short uuid, digenerate di Go
    certification_schema_id varchar(32) NOT NULL,
    document_type_id        varchar(32) NOT NULL,
    is_required             boolean     NOT NULL DEFAULT true,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_schema_document_requirements_schema FOREIGN KEY (certification_schema_id)
        REFERENCES certification_schemas (id) ON DELETE CASCADE,
    CONSTRAINT fk_schema_document_requirements_type FOREIGN KEY (document_type_id)
        REFERENCES document_types (id) ON DELETE RESTRICT,
    CONSTRAINT uq_schema_document_requirements UNIQUE (certification_schema_id, document_type_id)
);

DROP TRIGGER IF EXISTS trg_schema_document_requirements_updated_at ON schema_document_requirements;
CREATE TRIGGER trg_schema_document_requirements_updated_at
BEFORE UPDATE ON schema_document_requirements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
