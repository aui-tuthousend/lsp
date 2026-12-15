-- Menghapus kolom tanda tangan digital asesi (signature_file) yang sudah tidak
-- dipakai karena fitur berkas tanda tangan dihapus. Idempoten (DROP ... IF
-- EXISTS) agar aman dijalankan ulang tanpa tracking migrasi.
ALTER TABLE asesi_profiles DROP COLUMN IF EXISTS signature_file;
