-- Snapshot teks master pada baris record pra-asesmen (FR.MAPA.01, FR.MAPA.02,
-- FR.AK.01). Tujuan: history record tidak ikut berubah ketika master (unit,
-- metode, instrumen) atau pemetaannya diubah setelah record dibuat.
--
-- Kolom id tetap dipertahankan (integritas referensial + filter); kolom snapshot
-- dipakai untuk tampilan. Baris lama di-backfill dari master saat migrasi agar
-- tampilan tetap konsisten.

-- FR.MAPA.01: baris unit rencana asesmen (unit + metode + instrumen).
ALTER TABLE assessment_plan_units
    ADD COLUMN IF NOT EXISTS unit_code   varchar(50),
    ADD COLUMN IF NOT EXISTS unit_title  varchar(255),
    ADD COLUMN IF NOT EXISTS method_code varchar(50),
    ADD COLUMN IF NOT EXISTS method_name text;

UPDATE assessment_plan_units u
SET unit_code   = (SELECT cu.code  FROM competency_units cu    WHERE cu.id = u.competency_unit_id),
    unit_title  = (SELECT cu.title FROM competency_units cu    WHERE cu.id = u.competency_unit_id),
    method_code = (SELECT m.code   FROM assessment_methods m   WHERE m.id = u.assessment_method_id),
    method_name = (SELECT m.name   FROM assessment_methods m   WHERE m.id = u.assessment_method_id)
WHERE u.unit_code IS NULL OR u.method_name IS NULL;

-- FR.MAPA.02: peta instrumen asesmen (instrumen + unit + KUK).
ALTER TABLE application_instruments
    ADD COLUMN IF NOT EXISTS instrument_code  varchar(20),
    ADD COLUMN IF NOT EXISTS instrument_name  text,
    ADD COLUMN IF NOT EXISTS unit_code        varchar(50),
    ADD COLUMN IF NOT EXISTS unit_title       varchar(255),
    ADD COLUMN IF NOT EXISTS criteria_content text;

UPDATE application_instruments m
SET instrument_code  = (SELECT ia.code    FROM instruments_assessment ia    WHERE ia.id = m.instrument_id),
    instrument_name  = (SELECT ia.name    FROM instruments_assessment ia    WHERE ia.id = m.instrument_id),
    unit_code        = (SELECT cu.code    FROM competency_units cu          WHERE cu.id = m.competency_unit_id),
    unit_title       = (SELECT cu.title   FROM competency_units cu          WHERE cu.id = m.competency_unit_id),
    criteria_content = (SELECT k.content  FROM competency_unit_criteria k   WHERE k.id = m.competency_unit_criteria_id)
WHERE m.instrument_name IS NULL OR m.unit_title IS NULL;

-- FR.AK.01: bukti/metode yang disetujui (snapshot kode + nama metode).
ALTER TABLE assessment_agreement_methods
    ADD COLUMN IF NOT EXISTS method_code varchar(50),
    ADD COLUMN IF NOT EXISTS method_name text;

UPDATE assessment_agreement_methods a
SET method_code = (SELECT m.code FROM assessment_methods m WHERE m.id = a.assessment_method_id),
    method_name = (SELECT m.name FROM assessment_methods m WHERE m.id = a.assessment_method_id)
WHERE a.method_name IS NULL;
