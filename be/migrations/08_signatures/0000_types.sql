-- Tipe enum untuk modul tanda tangan/verifikasi QR.

-- Formulir yang ditandatangani/diverifikasi lewat QR.
DO $$ BEGIN
    CREATE TYPE form_entitas AS ENUM (
        'permohonan',            -- FR.APL.01
        'asesmen_mandiri',       -- FR.APL.02
        'persetujuan_asesmen',
        'pra_asesmen',           -- FR.AK.01
        'proses_asesmen',        -- ujian
        'rekaman_asesmen',       -- FR.AK.02
        'penyesuaian_wajar',     -- FR.AK.07
        'rencana_asesmen',       -- FR.MAPA.01
        'umpan_balik'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Pihak yang melakukan verifikasi QR.
DO $$ BEGIN
    CREATE TYPE signer_role AS ENUM ('asesi', 'asesor', 'asesor_ulang');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Status sebuah token verifikasi.
DO $$ BEGIN
    CREATE TYPE signature_status AS ENUM ('menunggu', 'dipakai', 'kadaluarsa', 'dibatalkan');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
