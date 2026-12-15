-- Tipe enum untuk modul pra-asesmen (FR.AK.01..AK.07, MAPA.01/MAPA.02).

-- Status siklus hidup form: DRAFT -> ACCEPTED / REJECTED.
DO $$ BEGIN
    CREATE TYPE form_status AS ENUM ('DRAFT', 'ACCEPTED', 'REJECTED', 'VALIDATED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
