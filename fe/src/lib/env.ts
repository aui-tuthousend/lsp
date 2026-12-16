// Flag lingkungan build (nilainya di-bake Vite saat build).
//
// Di production, tombol tautan QR asesi ("Buka di laman baru" & "Salin tautan")
// disembunyikan agar asesi wajib memindai QR dengan perangkat lain, bukan
// membuka tautan verifikasi di perangkat yang sama.
export const IS_PRODUCTION = import.meta.env.PROD
