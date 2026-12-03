-- FR.AK.02 Rekaman Asesmen Kompetensi (dua tanda tangan: Asesor lalu Asesi).
-- Baris dibuat OTOMATIS saat Proses Asesmen selesai. Asesor mengisi bukti per unit
-- + rekomendasi + tindak lanjut + komentar lalu scan QR (Asesor); Asesi scan QR
-- (Asesi) -> memicu asesi_feedbacks_application (+ assessment_appeals bila rekomendasi
-- 'NOT_RECOMMENDED'). Bukti per unit ada di tabel terpisah.
CREATE TABLE assessment_records (
    id             varchar(32)     PRIMARY KEY,
    application_id varchar(32)     NOT NULL,
    recommendation asesor_decision,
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

-- Bukti per Unit Kompetensi pada FR.AK.02 (M:N unit <-> metode bukti).
-- Metode memakai nilai enum evidence_option.
CREATE TABLE assessment_record_evidences (
    id                   varchar(32)     PRIMARY KEY,
    assessment_record_id varchar(32)     NOT NULL,
    competency_unit_id   varchar(32)     NOT NULL,
    evidence_method      evidence_option NOT NULL,
    created_at           timestamptz     NOT NULL DEFAULT now(),
    updated_at           timestamptz     NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_record_evidences UNIQUE (assessment_record_id, competency_unit_id, evidence_method),
    CONSTRAINT fk_assessment_record_evidences_record FOREIGN KEY (assessment_record_id)
        REFERENCES assessment_records (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_record_evidences_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE RESTRICT
);
CREATE INDEX idx_assessment_record_evidences_unit ON assessment_record_evidences (competency_unit_id);
