-- FR.AK.02 Rekaman Asesmen Kompetensi (dua tanda tangan: Asesor lalu Asesi).
-- Baris dibuat OTOMATIS saat Proses Asesmen selesai. Asesor mengisi bukti per unit
-- + rekomendasi + tindak lanjut + komentar lalu scan QR (Asesor); Asesi scan QR
-- (Asesi) -> memicu asesi_feedbacks_application (+ assessment_appeals bila rekomendasi
-- 'NOT_RECOMMENDED'). Bukti per unit ada di tabel terpisah.
CREATE TABLE IF NOT EXISTS assessment_records (
    id             varchar(32)     PRIMARY KEY,
    application_id varchar(32)     NOT NULL,
    is_recommended boolean,                                      -- rekomendasi asesor (true=RECOMMENDED)
    follow_up      text,
    comment        text,
    status         form_status     NOT NULL DEFAULT 'DRAFT',
    submitted_at   timestamptz,
    processed_by   varchar(32),
    processed_at   timestamptz,
    created_at     timestamptz     NOT NULL DEFAULT now(),
    updated_at     timestamptz     NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_records_application UNIQUE (application_id),
    CONSTRAINT fk_assessment_records_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_records_processor FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
);
