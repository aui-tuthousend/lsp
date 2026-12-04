-- Tipe enum untuk modul APL-01 (permohonan sertifikasi).

-- Status siklus hidup permohonan (FR-APL01-03 & FR-APL01-04).
DO $$ BEGIN
    CREATE TYPE application_status AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Tujuan asesmen (istilah regulasi BNSP).
DO $$ BEGIN
    CREATE TYPE assessment_purpose AS ENUM (
        'SERTIFIKASI', 'SERTIFIKASI_ULANG', 'REKOGNISI_PEMBELAJARAN_LAMPAU', 'PENGAKUAN_KOMPETENSI_TERKINI'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Metode pelaksanaan asesmen.
DO $$ BEGIN
    CREATE TYPE assessment_mode AS ENUM ('ONLINE', 'OFFLINE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Status kelengkapan tiap bukti dasar (FR-APL01-02).
DO $$ BEGIN
    CREATE TYPE document_status AS ENUM ('BELUM_LENGKAP', 'MEMENUHI_SYARAT', 'TIDAK_MEMENUHI_SYARAT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
