-- Berkas tanda tangan digital asesor (foto JPG/PNG).
--
-- Objek disimpan sebagai object key pada bucket privat (pola sama dengan berkas
-- profil lain). Dipakai untuk mengisi area tanda tangan asesor pada export PDF
-- (FR.APL.02) setelah asesor memverifikasi QR persetujuan.
ALTER TABLE asesor_profiles
    ADD COLUMN IF NOT EXISTS signature_file varchar(255);
