-- FR-APL-02: asesmen mandiri dipindah dari tingkat UNIT ke tingkat ELEMEN.
--
-- Menggantikan `independent_assessment_units` (+ `independent_assessment_unit_files`)
-- dengan `independent_assessment_elements`: satu baris per ELEMEN kompetensi, berisi
-- pernyataan mandiri asesi (kompeten/belum kompeten) dan verifikasi asesor.
-- Daftar KUK (competency_unit_criteria) hanya ditampilkan sebagai konteks (read-only).
--
-- Kompatibilitas data lama: jawaban per unit disebar (propagate) ke setiap elemen
-- milik unit tersebut. Unit yang belum punya elemen tidak dapat direpresentasikan
-- pada tingkat elemen (jawabannya tidak ikut termigrasi).
CREATE TABLE IF NOT EXISTS independent_assessment_elements (
    id                         varchar(32) PRIMARY KEY,   -- short uuid, digenerate di Go
    assessment_id              varchar(32) NOT NULL,
    competency_unit_element_id varchar(32) NOT NULL,      -- elemen yang dinilai
    competency_unit_id         varchar(32) NOT NULL,      -- unit induk (untuk grouping/filter)
    is_competent               boolean,                   -- pernyataan asesi (null = belum dijawab)
    asesor_is_verified         boolean,                   -- verifikasi asesor (null = belum)
    created_at                 timestamptz NOT NULL DEFAULT now(),
    updated_at                 timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_independent_assessment_elements UNIQUE (assessment_id, competency_unit_element_id),
    CONSTRAINT fk_independent_assessment_elements_assessment FOREIGN KEY (assessment_id)
        REFERENCES independent_assessments (id) ON DELETE CASCADE,
    CONSTRAINT fk_independent_assessment_elements_element FOREIGN KEY (competency_unit_element_id)
        REFERENCES competency_unit_elements (id) ON DELETE RESTRICT,
    CONSTRAINT fk_independent_assessment_elements_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_independent_assessment_elements_updated_at ON independent_assessment_elements;
CREATE TRIGGER trg_independent_assessment_elements_updated_at
BEFORE UPDATE ON independent_assessment_elements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_independent_assessment_elements_assessment ON independent_assessment_elements (assessment_id);
CREATE INDEX IF NOT EXISTS idx_independent_assessment_elements_unit ON independent_assessment_elements (assessment_id, competency_unit_id);

-- Migrasi data lama: sebar jawaban tiap unit ke seluruh elemen milik unit tsb.
-- Dijaga oleh cek keberadaan tabel sumber agar aman dijalankan berulang.
DO $$
BEGIN
    IF to_regclass('independent_assessment_units') IS NOT NULL THEN
        INSERT INTO independent_assessment_elements (
            id, assessment_id, competency_unit_element_id, competency_unit_id,
            is_competent, asesor_is_verified, created_at, updated_at
        )
        SELECT
            md5(u.id || e.id),
            u.assessment_id,
            e.id,
            u.competency_unit_id,
            u.is_competent,
            u.asesor_is_verified,
            u.created_at,
            u.updated_at
        FROM independent_assessment_units u
        JOIN competency_unit_elements e ON e.competency_unit_id = u.competency_unit_id
        ON CONFLICT (assessment_id, competency_unit_element_id) DO NOTHING;
    END IF;
END $$;

-- Tabel lama tidak dipakai lagi (jawaban kini per elemen, tanpa pengumpulan berkas).
DROP TABLE IF EXISTS independent_assessment_unit_files;
DROP TABLE IF EXISTS independent_assessment_units;
