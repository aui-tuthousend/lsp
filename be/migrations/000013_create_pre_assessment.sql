-- FR.AK.01: Pra-Asesmen & Persetujuan Asesmen (diisi Asesor, Asesi scan QR).
--
-- Struktur ini diadaptasi dari aplikasi lama agar sesuai alur baru:
--   * merujuk permohonan APL-01 (certification_applications), bukan tabel lama.
--   * token QR TIDAK disimpan plaintext di sini; verifikasi QR memakai tabel
--     bersama form_signatures (entity per step: 'pra_asesmen', 'persetujuan_asesmen',
--     'penyesuaian_wajar', 'rencana_asesmen', 'umpan_balik'; role asesi/asesor),
--     sama seperti APL-02.
--   * kedua form bersifat 1:1 dengan permohonan.
--
-- Penamaan tabel/kolom memakai bahasa Inggris mengikuti tabel yang sudah ada
-- (certification_applications, competency_units, competency_unit_criteria, dst).

-- Status siklus hidup form: DRAFT -> ACCEPTED / REJECTED.
CREATE TYPE form_status AS ENUM ('DRAFT', 'ACCEPTED', 'REJECTED');

-- Opsi/metode pengumpulan bukti (multi-pilih, min. 1).
-- Nilai mengikuti konstanta FE (fe/src/lib/pra-asesmen.ts) dan kolom metode
-- bukti pada rekaman asesmen (FR.AK.02).
CREATE TYPE evidence_option AS ENUM (
    'OBSERVASI_DEMONSTRASI',
    'PORTOFOLIO',
    'PERTANYAAN_WAWANCARA',
    'PERTANYAAN_LISAN',
    'PERTANYAAN_TERTULIS',
    'PROYEK_KERJA',
    'LAINNYA'
);

-- Keputusan admin atas banding asesmen (FR.AK.04).
CREATE TYPE appeal_decision AS ENUM ('ACCEPTED', 'REJECTED');

-- FR.AK.01 bagian Pra-Asesmen.
CREATE TABLE pre_assessments (
    id             varchar(32)  PRIMARY KEY,          -- short uuid, digenerate di Go
    application_id varchar(32)  NOT NULL,             -- permohonan APL-01 terkait
    code           varchar(50)  NOT NULL,             -- kode form, mis. 'FR.AK.01-2025-0001'
    zoom_link      varchar(255),                      -- link pertemuan (dikirim asesor)
    zoom_date      date,                              -- jadwal pertemuan
    checklist      text[] NOT NULL DEFAULT '{}',      -- 8 item ceklis tetap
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
    id                  varchar(32)  PRIMARY KEY,
    application_id      varchar(32)  NOT NULL,
    code                varchar(50)  NOT NULL,
    evidence_options    evidence_option[],                  -- multi-pilih (min. 1)
    implementation_date date,                          -- tanggal pelaksanaan
    implementation_time time,                          -- waktu pelaksanaan
    zoom_link           varchar(255),
    zoom_date           date,
    zoom_time           varchar(5),                    -- jam pertemuan 'HH:MM'
    statements          boolean[],                     -- 3 pernyataan tetap
    status              form_status  NOT NULL DEFAULT 'DRAFT',
    submitted_at        timestamptz,
    processed_by        varchar(32),
    processed_at        timestamptz,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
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

-- ============================================================================
-- FR.AK.07 - Ceklis Penyesuaian yang Wajar dan Beralasan (Reasonable Adjustment)
-- Menilai apakah Asesi punya keterbatasan & penyesuaian apa yang diberikan.
-- ============================================================================
CREATE TABLE reasonable_adjustments_application (
    id                             varchar(32) PRIMARY KEY,
    application_id                 varchar(32) NOT NULL,
    code                           varchar(50) NOT NULL,
    has_limitation                 boolean,                          -- kesimpulan
    note                           text,
    -- Bagian B: penyesuaian rencana asesmen.
    -- Metode & instrumen TIDAK disimpan di sini -> rujuk assessment_plan_units (MAPA.01).
    answers                        boolean[],                        -- [pertanyaan 1, pertanyaan 2] Ya/Tidak
    industry_standard_reference    text,                             -- keputusan pertanyaan 1
    sop_reference                  text,
    technical_regulation_reference text,
    status                         form_status NOT NULL DEFAULT 'DRAFT',
    submitted_at                   timestamptz,
    processed_by                   varchar(32),
    processed_at                   timestamptz,
    created_at                     timestamptz NOT NULL DEFAULT now(),
    updated_at                     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustments_application           UNIQUE (application_id),
    CONSTRAINT uq_reasonable_adjustments_application_code      UNIQUE (code),
    CONSTRAINT fk_reasonable_adjustments_application           FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustments_application_processor FOREIGN KEY (processed_by)
        REFERENCES users (id) ON DELETE SET NULL
);

-- ============================================================================
-- FR.AK.07 - MASTER (item baku, dikelola Admin; sama untuk semua pengajuan)
-- ============================================================================
CREATE TABLE reasonable_adjustments (
    id             varchar(32) PRIMARY KEY,
    code           varchar(50) NOT NULL,     -- mis. 'keterbatasan_bahasa'
    characteristic text        NOT NULL,     -- teks baris Bagian A
    sort_order     smallint    NOT NULL DEFAULT 0,
    is_active      boolean     NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustments_code UNIQUE (code)
);

-- Opsi checkbox baku untuk tiap baris Bagian A.
CREATE TABLE reasonable_adjustment_options (
    id                       varchar(32) PRIMARY KEY,
    reasonable_adjustment_id varchar(32) NOT NULL,   -- master reasonable_adjustments
    option                   text        NOT NULL,   -- mis. "Menggunakan ceklis observasi/demonstrasi"
    sort_order               smallint    NOT NULL DEFAULT 0,
    is_active                boolean     NOT NULL DEFAULT true,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_reasonable_adjustment_options_adjustment FOREIGN KEY (reasonable_adjustment_id)
        REFERENCES reasonable_adjustments (id) ON DELETE CASCADE
);

-- ============================================================================
-- FR.AK.07 - JAWABAN (per pengajuan; menunjuk ke master)
-- ============================================================================
CREATE TABLE reasonable_adjustment_answers (
    id                                    varchar(32) PRIMARY KEY,
    reasonable_adjustments_application_id varchar(32) NOT NULL,   -- form FR.AK.07 pengajuan
    reasonable_adjustment_id              varchar(32) NOT NULL,   -- master reasonable_adjustments
    is_required                           boolean,             -- kolom "Diperlukan penyesuaian? Ya/Tidak"; NULL = belum diisi
    description                           text,
    created_at                            timestamptz NOT NULL DEFAULT now(),
    updated_at                            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustment_answers UNIQUE (reasonable_adjustments_application_id, reasonable_adjustment_id),
    CONSTRAINT fk_reasonable_adjustment_answers_application FOREIGN KEY (reasonable_adjustments_application_id)
        REFERENCES reasonable_adjustments_application (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustment_answers_adjustment FOREIGN KEY (reasonable_adjustment_id)
        REFERENCES reasonable_adjustments (id) ON DELETE RESTRICT
);

-- Opsi yang dicentang untuk tiap jawaban Bagian A (multi-pilih).
CREATE TABLE reasonable_adjustment_answer_options (
    id                              varchar(32) PRIMARY KEY,
    reasonable_adjustment_answer_id varchar(32) NOT NULL,
    reasonable_adjustment_option_id varchar(32) NOT NULL,
    created_at                      timestamptz NOT NULL DEFAULT now(),
    updated_at                      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustment_answer_options UNIQUE (reasonable_adjustment_answer_id, reasonable_adjustment_option_id),
    CONSTRAINT fk_reasonable_adjustment_answer_options_answer FOREIGN KEY (reasonable_adjustment_answer_id)
        REFERENCES reasonable_adjustment_answers (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustment_answer_options_option FOREIGN KEY (reasonable_adjustment_option_id)
        REFERENCES reasonable_adjustment_options (id) ON DELETE RESTRICT
);


-- Banding Asesmen FR.AK.04
CREATE TABLE assessment_appeals (
    id                    varchar(32)      PRIMARY KEY,
    application_id        varchar(32)      NOT NULL,
    code                  varchar(50)      NOT NULL,
    process_explained     boolean,
    discussed_with_asesor boolean,
    involves_third_party  boolean,
    appeal_reason         text,
    submitted_at          timestamptz,
    decision              appeal_decision,
    admin_note            text,
    processed_by          varchar(32),
    processed_at          timestamptz,
    created_at            timestamptz      NOT NULL DEFAULT now(),
    updated_at            timestamptz      NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_appeals_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_appeals_code        UNIQUE (code),
    CONSTRAINT fk_assessment_appeals_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_appeals_processor FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
);

-- Umpan Balik dari Asesi FR.AK.03 (satu arah, tanpa tanda tangan pihak lain).
CREATE TABLE asesi_feedbacks_application (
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

-- Master komponen baku umpan balik Asesi (10 item tetap, sama untuk semua pengajuan).
CREATE TABLE asesi_feedbacks (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,     -- mis. 'penjelasan_proses'
    component  text        NOT NULL,     -- teks komponen umpan balik
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_feedbacks_code UNIQUE (code)
);

-- Jawaban umpan balik per pengajuan (per komponen: Ya/Tidak + catatan).
CREATE TABLE asesi_feedback_answers (
    id                             varchar(32) PRIMARY KEY,
    asesi_feedbacks_application_id varchar(32) NOT NULL,   -- form umpan balik pengajuan
    asesi_feedback_id              varchar(32) NOT NULL,   -- master asesi_feedbacks
    result                         boolean,             -- Ya/Tidak; NULL = belum diisi
    note                           text,                -- Catatan/Komentar Asesi per komponen
    created_at                     timestamptz NOT NULL DEFAULT now(),
    updated_at                     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_feedback_answers UNIQUE (asesi_feedbacks_application_id, asesi_feedback_id),
    CONSTRAINT fk_asesi_feedback_answers_application FOREIGN KEY (asesi_feedbacks_application_id)
        REFERENCES asesi_feedbacks_application (id) ON DELETE CASCADE,
    CONSTRAINT fk_asesi_feedback_answers_feedback FOREIGN KEY (asesi_feedback_id)
        REFERENCES asesi_feedbacks (id) ON DELETE RESTRICT
);

-- ============================================================================
-- Master Instrumen Asesmen (IA.01..IA.11).
-- Dikelola Admin; sama untuk semua pengajuan. Dipakai oleh MAPA.01 (kolom
-- instrument_id pada assessment_plan_units) dan MAPA.02 (application_instruments),
-- serta oleh potensi asesi (000014). Diletakkan di sini agar FK dapat inline.
-- ============================================================================
CREATE TABLE instruments_assessment (
    id         varchar(32) PRIMARY KEY,
    code       varchar(20) NOT NULL,     -- 'IA.01'..'IA.11'
    name       text        NOT NULL,     -- mis. "Ceklis Observasi"
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_instruments_assessment_code UNIQUE (code)
);d

-- ============================================================================
-- FR.MAPA.01 - Merencanakan Aktivitas dan Proses Asesmen (Assessment Plan)
-- Disusun ASESOR, menandatangani berpasangan (Asesor + Asesi).
-- Ini "rencana asesmen": tiap unit kompetensi dipetakan ke metode & instrumen.
-- ============================================================================
CREATE TABLE assessment_plans (
    id                        varchar(32)  PRIMARY KEY,
    application_id            varchar(32)  NOT NULL,
    code                      varchar(50)  NOT NULL,           -- mis. MAPA01-YYYYMMDD-XXXXXX
    prepared_by               varchar(32)  NOT NULL,           -- Asesor penyusun
    note                      text,
    status                    form_status  NOT NULL DEFAULT 'DRAFT',
    submitted_at              timestamptz,
    processed_by              varchar(32),
    processed_at              timestamptz,
    created_at                timestamptz  NOT NULL DEFAULT now(),
    updated_at                timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_plans_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_plans_code        UNIQUE (code),
    CONSTRAINT fk_assessment_plans_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_plans_preparer FOREIGN KEY (prepared_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_plans_processor FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
);

-- Detail per Unit Kompetensi: metode asesmen + instrumen + bukti pendukung.
CREATE TABLE assessment_plan_units (
    id                 varchar(32) PRIMARY KEY,
    assessment_plan_id varchar(32) NOT NULL,
    competency_unit_id varchar(32) NOT NULL,
    evidence_method    evidence_option NOT NULL, -- nilai enum evidence_option
    instrument_id      varchar(32),              -- FK master instrumen (IA.01..IA.11)
    evidence           text,                     -- bukti pendukung yang disiapkan
    sort_order         smallint    NOT NULL DEFAULT 0,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_plan_units UNIQUE (assessment_plan_id, competency_unit_id),
    CONSTRAINT fk_assessment_plan_units_plan FOREIGN KEY (assessment_plan_id) REFERENCES assessment_plans (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_plan_units_unit FOREIGN KEY (competency_unit_id) REFERENCES competency_units (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_plan_units_instrument FOREIGN KEY (instrument_id) REFERENCES instruments_assessment (id) ON DELETE RESTRICT
);
CREATE INDEX idx_assessment_plan_units_unit ON assessment_plan_units (competency_unit_id);

-- ============================================================================
-- FR.MAPA.02 - Peta Instrumen Asesmen (instance hub)
-- Matriks: instrumen (IA.01..IA.11) x Unit Kompetensi (opsional per KUK) untuk
-- sebuah permohonan. Ini juga "instance hub": tiap tabel detail per-IA
-- (IA.01..IA.11) merujuk ke baris di sini lewat kolom application_instrument_id.
-- Sumber baris: hasil MAPA.01/MAPA.02 dan/atau potensi asesi terpilih.
-- ============================================================================
CREATE TABLE application_instruments (
    id                          varchar(32) PRIMARY KEY,
    application_id              varchar(32) NOT NULL,   -- instance per permohonan (asesi)
    instrument_id               varchar(32) NOT NULL,   -- FK master instrumen (IA.01..IA.11)
    competency_unit_id          varchar(32) NOT NULL,
    competency_unit_criteria_id varchar(32),            -- opsional: bila dipetakan per KUK
    sort_order                  smallint    NOT NULL DEFAULT 0,
    created_at                  timestamptz NOT NULL DEFAULT now(),
    updated_at                  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_application_instruments_application FOREIGN KEY (application_id) REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_application_instruments_instrument FOREIGN KEY (instrument_id) REFERENCES instruments_assessment (id) ON DELETE RESTRICT,
    CONSTRAINT fk_application_instruments_unit FOREIGN KEY (competency_unit_id) REFERENCES competency_units (id) ON DELETE RESTRICT,
    CONSTRAINT fk_application_instruments_kuk  FOREIGN KEY (competency_unit_criteria_id) REFERENCES competency_unit_criteria (id) ON DELETE SET NULL
);
-- Satu instrumen tidak boleh dipetakan dua kali ke unit/KUK yang sama
-- (NULL KUK disamakan lewat COALESCE).
CREATE UNIQUE INDEX uq_application_instruments_instance ON application_instruments
    (application_id, instrument_id, competency_unit_id, COALESCE(competency_unit_criteria_id, ''));
CREATE INDEX idx_application_instruments_instrument ON application_instruments (instrument_id);
