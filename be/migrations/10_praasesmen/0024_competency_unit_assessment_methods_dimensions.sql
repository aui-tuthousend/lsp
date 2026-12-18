-- Pemetaan metode asesmen kini berdimensi: per (unit, metode, potensi asesi, jenis TUK).
-- Kolom dimensi ditambahkan; baris lama (tanpa dimensi) dibersihkan sekali agar
-- NOT NULL valid. Baris baru selalu mengisi kedua kolom, sehingga DELETE ini
-- tidak berdampak pada pemetaan yang sudah dikonfigurasi ulang.
ALTER TABLE competency_unit_assessment_methods
    ADD COLUMN IF NOT EXISTS asesi_potential_id varchar(32),
    ADD COLUMN IF NOT EXISTS tuk_type_id        varchar(32);

DELETE FROM competency_unit_assessment_methods
WHERE asesi_potential_id IS NULL OR tuk_type_id IS NULL;

ALTER TABLE competency_unit_assessment_methods
    ALTER COLUMN asesi_potential_id SET NOT NULL,
    ALTER COLUMN tuk_type_id        SET NOT NULL;

ALTER TABLE competency_unit_assessment_methods
    DROP CONSTRAINT IF EXISTS pk_competency_unit_assessment_methods;
ALTER TABLE competency_unit_assessment_methods
    ADD CONSTRAINT pk_competency_unit_assessment_methods
        PRIMARY KEY (competency_unit_id, assessment_method_id, asesi_potential_id, tuk_type_id);

ALTER TABLE competency_unit_assessment_methods
    DROP CONSTRAINT IF EXISTS fk_cuam_potential;
ALTER TABLE competency_unit_assessment_methods
    ADD CONSTRAINT fk_cuam_potential FOREIGN KEY (asesi_potential_id)
        REFERENCES asesi_potentials (id) ON DELETE CASCADE;

ALTER TABLE competency_unit_assessment_methods
    DROP CONSTRAINT IF EXISTS fk_cuam_tuk_type;
ALTER TABLE competency_unit_assessment_methods
    ADD CONSTRAINT fk_cuam_tuk_type FOREIGN KEY (tuk_type_id)
        REFERENCES tuk_types (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_cuam_potential_tuk
    ON competency_unit_assessment_methods (asesi_potential_id, tuk_type_id);
