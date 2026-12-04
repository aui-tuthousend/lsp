-- Tipe enum untuk modul penugasan asesor.

DO $$ BEGIN
    CREATE TYPE asesor_assignment_status AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
