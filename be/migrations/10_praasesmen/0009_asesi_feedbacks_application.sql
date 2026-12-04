-- Umpan Balik dari Asesi FR.AK.03 (satu arah, tanpa tanda tangan pihak lain).
CREATE TABLE IF NOT EXISTS asesi_feedbacks_application (
    id             varchar(32) PRIMARY KEY,
    application_id varchar(32) NOT NULL,
    other_notes    text,              -- "Catatan/komentar lainnya (apabila ada)"
    submitted_at   timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_feedbacks_application UNIQUE (application_id),
    CONSTRAINT fk_asesi_feedbacks_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE
);
