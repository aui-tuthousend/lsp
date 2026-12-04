-- Bukti kelengkapan dasar per jenis dokumen (FR-APL01-02).
-- Jenis dokumen yang relevan ditentukan oleh schema_document_requirements.
CREATE TABLE IF NOT EXISTS application_documents (
    id               varchar(32)     PRIMARY KEY,
    application_id   varchar(32)     NOT NULL,
    document_type_id varchar(32)     NOT NULL,
    file_url         varchar(255),                          -- URL hasil client-side upload (R2)
    status           document_status NOT NULL DEFAULT 'BELUM_LENGKAP',
    note             text,                                  -- catatan verifikasi admin
    verified_at      timestamptz,
    created_at       timestamptz     NOT NULL DEFAULT now(),
    updated_at       timestamptz     NOT NULL DEFAULT now(),
    CONSTRAINT uq_application_documents UNIQUE (application_id, document_type_id),
    CONSTRAINT fk_application_documents_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_application_documents_type FOREIGN KEY (document_type_id)
        REFERENCES document_types (id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_application_documents_updated_at ON application_documents;
CREATE TRIGGER trg_application_documents_updated_at
BEFORE UPDATE ON application_documents
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
