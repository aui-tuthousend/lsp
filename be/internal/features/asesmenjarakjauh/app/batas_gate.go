package app

// Gerbang identitas batas gerakan pada penyimpanan potret AI (T18).
//
// Dipisah dari ai_worker.go supaya aturannya bisa diuji tanpa membangun
// seluruh jalur worker, dan supaya tidak ada dua salinan aturan yang bisa
// menyimpang.

import (
	"strings"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// PeriksaIdentitasBatas menolak result penilaian yang tidak membawa identitas
// batas gerakan yang sah.
//
// Aturan:
//   - Penilaian tidak diminta (AssessmentJSON kosong): tidak ada potret yang
//     akan disimpan, jadi hash tidak diperlukan. Ini bukan pelonggaran --
//     tanpa penilaian tidak ada klaim integritas yang dibuat.
//   - Penilaian diminta: hash WAJIB ada dan berformat 64 hex huruf kecil.
//
// Hash yang salah format ditolak di sini, bukan dibiarkan sampai constraint DB
// menolaknya: galat constraint akan terbaca sebagai masalah database, padahal
// penyebabnya data yang tidak sah.
func PeriksaIdentitasBatas(res *domain.AnalyzeResult) error {
	if res == nil {
		return domain.ErrBatasKosong
	}
	if len(res.AssessmentJSON) == 0 {
		return nil
	}
	if res.BatasSHA256 == nil || strings.TrimSpace(*res.BatasSHA256) == "" {
		return domain.ErrBatasHashHilang
	}
	if !domain.HexSHA256Valid(*res.BatasSHA256) {
		return domain.ErrBatasHashTidakSah
	}
	return nil
}
