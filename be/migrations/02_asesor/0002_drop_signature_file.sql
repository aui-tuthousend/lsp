-- Menghapus kolom tanda tangan digital asesor (signature_file) yang sudah tidak
-- dipakai karena fitur berkas tanda tangan dihapus. Idempoten (DROP ... IF
-- EXISTS) agar aman dijalankan ulang tanpa tracking migrasi.
ALTER TABLE asesor_profiles DROP COLUMN IF EXISTS signature_file;
