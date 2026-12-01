-- FR.AK.01: Pra-Asesmen & Persetujuan Asesmen (diisi Asesor, Asesi scan QR).
--
-- Struktur ini diadaptasi dari aplikasi lama agar sesuai alur baru:
--   * merujuk permohonan APL-01 (certification_applications), bukan tabel lama.
--   * token QR TIDAK disimpan plaintext di sini; verifikasi QR memakai tabel
--     bersama form_signatures (entity 'pra_asesmen' / 'persetujuan_asesmen',
--     role asesi/asesor), sama seperti APL-02.
--   * kedua form bersifat 1:1 dengan permohonan.

-- Status siklus hidup form: draft -> disetujui / ditolak.
CREATE TYPE form_status AS ENUM ('DRAFT', 'ACCEPTED', 'REJECTED');

-- Opsi/metode pengumpulan bukti pada persetujuan asesmen (multi-pilih, min. 1).
CREATE TYPE evidence_option AS ENUM (
    'OBSERVASI_DEMONSTRASI',
    'PORTOFOLIO',
    'PERTANYAAN_WAWANCARA',
    'PERTANYAAN_LISAN',
    'PERTANYAAN_TERTULIS',
    'PROYEK_KERJA',
    'LAINNYA'
);

-- FR.AK.01 bagian Pra-Asesmen.
CREATE TABLE pre_assessments (
    id             varchar(32)  PRIMARY KEY,          -- short uuid, digenerate di Go
    application_id varchar(32)  NOT NULL,             -- permohonan APL-01 terkait
    code           varchar(50)  NOT NULL,             -- kode form, mis. 'FR.AK.01-2025-0001'
    zoom_link      varchar(255),                      -- link pertemuan (dikirim asesor)
    zoom_date      date,                              -- jadwal pertemuan
    checklist      boolean[],                         -- 8 item ceklis tetap
    status         form_status  NOT NULL DEFAULT 'DRAFT', 
    submitted_at   timestamptz,                       -- saat asesor mengajukan
    processed_by   varchar(32),                       -- asesor pemroses
    processed_at   timestamptz,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_pre_assessments_application UNIQUE (application_id),
    CONSTRAINT uq_pre_assessments_code        UNIQUE (code),
    CONSTRAINT fk_pre_assessments_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_pre_assessments_processor   FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL
);

-- FR.AK.01 bagian Persetujuan Asesmen & Kerahasiaan.
CREATE TABLE assessment_agreements (
    id                  varchar(32)       PRIMARY KEY,
    application_id      varchar(32)       NOT NULL,
    code                varchar(50)       NOT NULL,
    evidence_options    evidence_option[],             -- multi-pilih (min. 1)
    implementation_date date,                          -- tanggal pelaksanaan
    implementation_time time,                          -- waktu pelaksanaan
    zoom_link           varchar(255),
    zoom_date           date,
    zoom_time           varchar(5),                    -- jam pertemuan 'HH:MM'
    statements          boolean[],                     -- 3 pernyataan tetap
    status              form_status       NOT NULL DEFAULT 'DRAFT',
    submitted_at        timestamptz,
    processed_by        varchar(32),
    processed_at        timestamptz,
    created_at          timestamptz       NOT NULL DEFAULT now(),
    updated_at          timestamptz       NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_agreements_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_agreements_code        UNIQUE (code),
    CONSTRAINT fk_assessment_agreements_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_agreements_processor   FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL
);

CREATE TRIGGER trg_pre_assessments_updated_at
BEFORE UPDATE ON pre_assessments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_assessment_agreements_updated_at
BEFORE UPDATE ON assessment_agreements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_pre_assessments_status ON pre_assessments (status);
CREATE INDEX idx_assessment_agreements_status ON assessment_agreements (status);
