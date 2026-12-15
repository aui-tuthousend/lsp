package domain

import (
	"strings"

	"lsp/internal/platform/id"
)

// ObjectKeyVideoPrefix adalah awalan wajib untuk objek video asesmen jarak jauh.
// Bentuk lengkap: uploads/video/<user_id>/<YYYY>/<MM>/<uuid>.<ext>
//
// Prefix user diselipkan agar satu asesi tidak dapat menunjuk objek milik asesi
// lain (IDOR / object hijacking), sesuai coding standard §3.
const ObjectKeyVideoPrefix = "uploads/video/"

// ObjectKeyBatasPrefix adalah awalan wajib untuk objek CSV batas manual.
// Bentuk lengkap: uploads/batas/<YYYY>/<MM>/<uuid>.csv
//
// CSV batas diunggah oleh asesor (bukan asesi), jadi prefix-user tidak
// dipakai; yang dijaga: bentuk path, anti-traversal, dan ekstensi csv.
const ObjectKeyBatasPrefix = "uploads/batas/"

// Ekstensi video yang diterima. Selain ini ditolak: sidecar Alumada hanya
// menangani kontainer yang bisa dibaca PyAV/ffmpeg.
var allowedVideoExts = map[string]struct{}{
	"mp4": {}, "mov": {}, "webm": {}, "mkv": {},
}

// ValidasiObjectKeyVideo memastikan object_key video:
//  1. berawalan uploads/video/,
//  2. memuat tepat 4 segmen setelahnya (user, tahun, bulan, nama),
//  3. segmen user SAMA PERSIS dengan pemilik yang sedang login,
//  4. tahun 4 digit dan bulan 2 digit,
//  5. nama berkas berupa short uuid sah + ekstensi video yang dikenal,
//  6. tidak memuat '.' atau '..' sebagai segmen (anti path traversal).
//
// Mengembalikan ErrObjectKeyNotOwned bila bentuk sah tetapi milik user lain —
// itu 403, bukan 400, karena subjeknya sah dan hanya kepemilikan yang salah.
func ValidasiObjectKeyVideo(objectKey, userID string) error {
	if userID == "" {
		return ErrObjectKeyNotOwned
	}
	if !strings.HasPrefix(objectKey, ObjectKeyVideoPrefix) {
		return ErrInvalidObjectKey
	}
	rest := strings.TrimPrefix(objectKey, ObjectKeyVideoPrefix)
	parts := strings.Split(rest, "/")
	if len(parts) != 4 {
		return ErrInvalidObjectKey
	}
	for _, p := range parts {
		if p == "" || p == "." || p == ".." || strings.Contains(p, "\\") {
			return ErrInvalidObjectKey
		}
	}

	// Kepemilikan diperiksa lebih dulu: bila user lain, subjeknya sudah pasti
	// bukan milik pemanggil, tak perlu membeberkan aturan bentuk selebihnya.
	if parts[0] != userID {
		return ErrObjectKeyNotOwned
	}
	if len(parts[1]) != 4 || !allDigits(parts[1]) {
		return ErrInvalidObjectKey
	}
	if len(parts[2]) != 2 || !allDigits(parts[2]) {
		return ErrInvalidObjectKey
	}

	name := parts[3]
	dot := strings.LastIndexByte(name, '.')
	if dot <= 0 || dot == len(name)-1 {
		return ErrInvalidObjectKey
	}
	if !id.IsValid(name[:dot]) {
		return ErrInvalidObjectKey
	}
	if _, ok := allowedVideoExts[strings.ToLower(name[dot+1:])]; !ok {
		return ErrInvalidObjectKey
	}
	return nil
}

// ValidasiObjectKeyBatas memastikan object_key CSV batas berbentuk sah dan
// bebas path traversal. Pemanggil (asesor) sudah terautentikasi RBAC di
// adapter HTTP; di sini cukup bentuk dan keamanan path.
func ValidasiObjectKeyBatas(objectKey string) error {
	if !strings.HasPrefix(objectKey, ObjectKeyBatasPrefix) {
		return ErrInvalidObjectKey
	}
	rest := strings.TrimPrefix(objectKey, ObjectKeyBatasPrefix)
	parts := strings.Split(rest, "/")
	if len(parts) != 3 {
		return ErrInvalidObjectKey
	}
	for _, p := range parts {
		if p == "" || p == "." || p == ".." || strings.Contains(p, "\\") {
			return ErrInvalidObjectKey
		}
	}
	if len(parts[0]) != 4 || !allDigits(parts[0]) {
		return ErrInvalidObjectKey
	}
	if len(parts[1]) != 2 || !allDigits(parts[1]) {
		return ErrInvalidObjectKey
	}
	name := parts[2]
	dot := strings.LastIndexByte(name, '.')
	if dot <= 0 || dot == len(name)-1 {
		return ErrInvalidObjectKey
	}
	if !id.IsValid(name[:dot]) {
		return ErrInvalidObjectKey
	}
	if strings.ToLower(name[dot+1:]) != "csv" {
		return ErrInvalidObjectKey
	}
	return nil
}

func allDigits(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}
