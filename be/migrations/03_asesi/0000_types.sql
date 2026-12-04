-- Tipe enum untuk modul asesi. Dibuat lebih dulu karena dipakai sebagai tipe kolom.
DO $$ BEGIN
    CREATE TYPE gender AS ENUM ('LAKI-LAKI', 'PEREMPUAN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE education_level AS ENUM (
        'SD', 'SMP', 'SMA_SMK', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
