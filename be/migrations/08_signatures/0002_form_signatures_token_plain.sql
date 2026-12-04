-- Salinan token mentah untuk KEPERLUAN TAMPILAN QR saja.
--
-- Verifikasi tetap memakai token_hash (sha256). Kolom ini memungkinkan QR
-- ditampilkan ulang (mis. dibuka kembali oleh asesor/asesi) tanpa harus
-- menerbitkan token baru — menghindari churn token & QR yang basi. Token
-- berumur pendek (lihat signatureTTL) dan hanya berlaku untuk satu formulir.
ALTER TABLE form_signatures
    ADD COLUMN IF NOT EXISTS token_plain varchar(64);
