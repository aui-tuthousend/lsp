-- Tipe enum untuk modul pra-asesmen (FR.AK.01..AK.07, MAPA.01/MAPA.02).

-- Status siklus hidup form: DRAFT -> ACCEPTED / REJECTED.
DO $$ BEGIN
    CREATE TYPE form_status AS ENUM ('DRAFT', 'ACCEPTED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Opsi/metode pengumpulan bukti (multi-pilih, min. 1).
-- Nilai mengikuti konstanta FE (fe/src/lib/pra-asesmen.ts) dan kolom metode
-- bukti pada rekaman asesmen (FR.AK.02).
DO $$ BEGIN
    CREATE TYPE evidence_option AS ENUM (
        'OBSERVASI_DEMONSTRASI',
        'PORTOFOLIO',
        'PERTANYAAN_WAWANCARA',
        'PERTANYAAN_LISAN',
        'PERTANYAAN_TERTULIS',
        'PROYEK_KERJA',
        'LAINNYA'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Keputusan admin atas banding asesmen (FR.AK.04).
DO $$ BEGIN
    CREATE TYPE appeal_decision AS ENUM ('ACCEPTED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
