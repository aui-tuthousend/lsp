-- Tipe enum untuk modul APL-02 (asesmen mandiri).

-- Status siklus hidup asesmen mandiri.
DO $$ BEGIN
    CREATE TYPE independent_assessment_status AS ENUM ('DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Rekomendasi/keputusan asesor atas asesmen mandiri.
DO $$ BEGIN
    CREATE TYPE asesor_decision AS ENUM ('RECOMMENDED', 'NOT_RECOMMENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
