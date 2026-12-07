-- Berkas tanda tangan digital asesi (foto JPG/PNG).
--
-- Objek disimpan sebagai object key pada bucket privat (pola sama dengan
-- photo/ktp_file/cv_file/npwp_file). Dipakai untuk mengisi area tanda tangan
-- pada export PDF (FR.APL.01 / FR.APL.02) setelah asesi memverifikasi QR.
ALTER TABLE asesi_profiles
    ADD COLUMN IF NOT EXISTS signature_file varchar(255);
