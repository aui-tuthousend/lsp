-- Tipe enum untuk modul asesmen jarak jauh (observasi demonstrasi terkomputerisasi).
-- Status job: PENDING -> PROCESSING -> DONE | FAILED.
DO $$ BEGIN
    CREATE TYPE remote_job_status AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Sumber batas gerakan: PROPOSED (detektor sinyal/AI draft) atau VERIFIED
-- (asesor manusia). Skor teknik hanya boleh dihitung dari batas VERIFIED.
DO $$ BEGIN
    CREATE TYPE boundary_source AS ENUM ('PROPOSED', 'VERIFIED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Keyakinan asesor atas batas yang diverifikasi (jujur, bukan formalitas).
DO $$ BEGIN
    CREATE TYPE boundary_confidence AS ENUM ('RENDAH', 'SEDANG', 'TINGGI');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Sumber segmen non-gerakan (pra/transisi/penutupan) dari pipeline Alumada.
DO $$ BEGIN
    CREATE TYPE movement_kind AS ENUM ('GERAKAN', 'NON_GERAKAN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
