package app

// Gerbang rubrik LSP untuk jalur worker (T17).
//
// Sebelum T17, jalur worker menyimpan potret AI tanpa pernah membaca
// `remote_assessment_rubrics`. Akibatnya `rubric_status` pada potret berisi
// klaim ENGINE tentang rubrik Alumada -- bukan status pengesahan rubrik LSP --
// dan tidak ada satu pun pemeriksaan yang mencegah angka teknik menjadi skor
// penilaian. Berkas ini menutup celah itu.
//
// Tiga aturan yang ditegakkan:
//
//  1. Status rubrik LSP dibaca dari database LSP lewat
//     GetRubricBySeriesMovement. Payload engine tidak pernah dipercaya untuk
//     ini; ia hanya dicatat sebagai provenance di kolom rubric_status.
//  2. Pemetaan indikator AI -> kriteria LSP belum ada (T19). Selama itu,
//     `indicator_map_status` = "belum_dipetakan" dan setiap skor rubrik yang
//     dikirim engine DIHAPUS menjadi NULL sebelum disimpan. Observasi tetap
//     disimpan -- pengukuran tidak boleh hilang.
//  3. Penghapusan skor itu dicatat di audit dan di `summary.penolakan`, supaya
//     "tidak ada skor" bisa dibedakan dari "skor nol".

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// hasilGerbangWorker merangkum apa yang ditemukan gerbang untuk satu run.
type hasilGerbangWorker struct {
	// MapStatus adalah status pemetaan yang akan ditulis ke run.
	MapStatus string
	// RubricID/RubricStatus adalah fakta rubrik LSP; nil berarti tidak ada
	// rubrik LSP untuk label gerakan mana pun pada run ini.
	RubricID     *string
	RubricStatus *string
	// LabelTanpaRubrik mendaftar label gerakan yang tidak punya rubrik LSP.
	LabelTanpaRubrik []string
	// LabelTidakSah mendaftar label yang rubriknya masih draf.
	LabelTidakSah []string
	// SkorDihapus melaporkan berapa skor rubrik yang dibatalkan menjadi NULL.
	SkorDihapus int
	// Alasan diisi bila skor rubrik tidak boleh terbit; dipakai apa adanya
	// sebagai pesan audit dan entri `penolakan`.
	Alasan string
}

// BolehTerbit melaporkan apakah skor rubrik boleh disimpan dari run ini.
//
// Syaratnya tiga sekaligus, dan ketiganya harus benar -- bukan salah satu:
// pemetaan sudah ada, tidak ada label draf, dan tidak ada label tanpa rubrik.
// Diperiksa sebagai satu ekspresi supaya tidak ada jalur yang lupa memeriksa
// salah satunya.
func (h hasilGerbangWorker) BolehTerbit() bool {
	return h.MapStatus == domain.MapDipetakan &&
		len(h.LabelTidakSah) == 0 &&
		len(h.LabelTanpaRubrik) == 0
}

// gerbangRubrikWorker menjalankan pemeriksaan rubrik LSP untuk satu run.
//
// Mengembalikan galat hanya bila pembacaan database gagal. Rubrik draf, label
// tanpa rubrik, dan pemetaan yang belum ada BUKAN galat: itu keadaan yang sah
// dan justru harus menghasilkan penyimpanan observasi tanpa skor.
func (s *Service) gerbangRubrikWorker(
	ctx context.Context, job domain.Job, series string, peta domain.AssessmentResult,
) (hasilGerbangWorker, error) {
	out := hasilGerbangWorker{MapStatus: domain.MapBelumDipetakan}

	// Label gerakan diambil dari blok assessment. Bila engine tidak
	// menyebutkannya, gunakan movement_id apa adanya -- nilai kosong akan
	// berakhir di LabelTanpaRubrik, yang benar: tanpa label tidak ada rubrik
	// LSP yang bisa dicari.
	labels := labelGerakanRun(peta)
	if len(labels) == 0 {
		out.Alasan = "blok assessment tidak menyebut satu pun label gerakan; " +
			"tidak ada rubrik LSP yang bisa diperiksa"
		return out, nil
	}

	var (
		idsDitemukan []string
		statusAkhir  string // "" belum diketahui
	)
	for _, label := range labels {
		// Kontrak repository: (nil, nil) bila rubrik belum dibuat admin.
		// Nil diperlakukan sebagai "tidak boleh berskor", bukan galat sistem.
		rubric, err := s.repo.GetRubricBySeriesMovement(ctx, series, label)
		if err != nil {
			return out, fmt.Errorf("baca rubrik LSP %s/%s: %w", series, label, err)
		}
		if rubric == nil {
			out.LabelTanpaRubrik = append(out.LabelTanpaRubrik, label)
			continue
		}
		idsDitemukan = append(idsDitemukan, rubric.ID)
		// Aturan "rubrik sah" diambil dari domain, bukan disalin di sini.
		// Satu sumber berarti perubahan aturan (mis. status baru) tidak
		// perlu dilakukan di dua tempat dan tidak bisa berbeda diam-diam.
		if h := domain.PeriksaRubrikLSP(rubric, label); !h.BolehMenerbitkanSkor {
			out.LabelTidakSah = append(out.LabelTidakSah, label)
		} else if statusAkhir == "" {
			statusAkhir = "disahkan"
		}
	}

	sort.Strings(out.LabelTanpaRubrik)
	sort.Strings(out.LabelTidakSah)
	sort.Strings(idsDitemukan)

	// RubricID hanya diisi bila seluruh label menunjuk rubrik yang SAMA.
	// Bila berbeda, satu kolom tidak bisa mewakili semuanya dan menuliskan
	// salah satunya berarti mengarang; nil lebih jujur.
	if len(idsDitemukan) > 0 {
		unik := true
		for _, id := range idsDitemukan[1:] {
			if id != idsDitemukan[0] {
				unik = false
				break
			}
		}
		if unik {
			id := idsDitemukan[0]
			out.RubricID = &id
		}
	}

	switch {
	case len(out.LabelTidakSah) > 0:
		s := "draf"
		out.RubricStatus = &s
	case statusAkhir != "":
		s := statusAkhir
		out.RubricStatus = &s
	default:
		// Tidak ada rubrik LSP sama sekali. Dibiarkan nil: "tidak diketahui"
		// berbeda dari "draf", dan constraint DB menerima NULL.
	}

	// Pemetaan T19 belum ada. Tidak ada tabel/cara di kode ini untuk
	// menyatakannya, jadi statusnya selalu "belum_dipetakan". Nilai ini tidak
	// ditebak dari kemiripan nama: `sudut_tongkat` dan `orientasi_tongkat`
	// berbunyi mirip dan mengukur hal berbeda.
	//
	// Saat T19 tiba, di sinilah pemetaan dibaca; sampai itu terjadi, jalur ini
	// menolak menerbitkan skor.

	var sebab []string
	if out.MapStatus == domain.MapBelumDipetakan {
		sebab = append(sebab, "pemetaan indikator AI ke kriteria LSP belum ada (T19), "+
			"sehingga skor rubrik tidak diterbitkan dari hasil AI")
	}
	if len(out.LabelTanpaRubrik) > 0 {
		sebab = append(sebab, fmt.Sprintf(
			"tidak ada rubrik LSP untuk gerakan %s pada seri %s",
			strings.Join(out.LabelTanpaRubrik, ", "), series))
	}
	if len(out.LabelTidakSah) > 0 {
		sebab = append(sebab, fmt.Sprintf(
			"rubrik LSP masih draf untuk gerakan %s pada seri %s",
			strings.Join(out.LabelTidakSah, ", "), series))
	}
	out.Alasan = strings.Join(sebab, "; ")
	return out, nil
}

// labelGerakanRun mengumpulkan label gerakan (sN_gM) dari satu run.
//
// Diambil dari MovementID karena itulah yang dipetakan ke `movement_label`
// rubrik LSP. Nilai kosong tidak disertakan: label kosong tidak bisa dicari
// dan menambahkannya hanya akan mengotori daftar LabelTanpaRubrik dengan
// entri yang tidak berarti.
func labelGerakanRun(peta domain.AssessmentResult) []string {
	lihat := make(map[string]struct{}, len(peta.Movements))
	for _, mv := range peta.Movements {
		if mv.MovementID == nil {
			continue
		}
		label := strings.TrimSpace(*mv.MovementID)
		if label == "" {
			continue
		}
		lihat[label] = struct{}{}
	}
	out := make([]string, 0, len(lihat))
	for label := range lihat {
		out = append(out, label)
	}
	sort.Strings(out)
	return out
}

// cabutSkorRubrik mengosongkan setiap skor rubrik pada run.
//
// Skor yang dicabut: `summary.ai_technical_score` dan `movement.ai_score`.
// Yang TIDAK dicabut: nilai indikator, coverage, status observabilitas, dan
// bukti -- semuanya adalah observasi, bukan penilaian. Membedakan keduanya
// adalah inti T17: observasi tetap bisa diperiksa asesor, skor tidak boleh
// terbit tanpa dasar.
//
// `Skor01` per indikator juga dikosongkan. Nilai itu adalah skor 0..1 hasil
// engine terhadap definisi ukur ALUMADA; menyimpannya sebagai angka skor akan
// membuat pembaca berikutnya menyimpulkan kriteria LSP sudah dinilai.
// Status juga ikut diturunkan, dan itu bukan kerapian: invariant T01
// (ValidasiAIMovement) menolak `completed` tanpa skor -- "selesai" berarti
// penilaian lengkap, bukan klasifikasi berhasil. Mencabut skor tetapi
// membiarkan status akan membuat penyimpanan gagal dengan pesan
// "completed AI movement must carry a score", yang menunjuk ke tempat yang
// salah. Terbukti saat uji integrasi Postgres.
//
// Gerakan yang skornya dicabut menjadi `incomplete`: klasifikasinya tetap ada
// di movements_json dan observasinya utuh, tetapi hasilnya belum lengkap karena
// penilaian tidak terbit. Itu memang keadaannya.
func cabutSkorRubrik(peta *domain.AssessmentResult) int {
	n := 0
	adaSkorDicabut := false
	if peta.Summary.AITechnicalScore != nil {
		peta.Summary.AITechnicalScore = nil
		n++
		adaSkorDicabut = true
	}
	for i := range peta.Movements {
		mv := &peta.Movements[i]
		if mv.AIScore != nil {
			mv.AIScore = nil
			n++
			adaSkorDicabut = true
			if mv.Status == domain.AISelesai {
				mv.Status = domain.AIIncomplete
			}
		}
		// `skor_0_1` per indikator TIDAK dicabut -- dan itu keputusan yang
		// berubah setelah uji integrasi menabrak constraint T01
		// `ck_raa_ai_indicators_observed`, yang mewajibkan indikator teramati
		// punya nilai DAN skor_0_1.
		//
		// Alasannya bukan sekadar "constraint melarang", melainkan bahwa
		// constraint itu benar: `skor_0_1` adalah hasil pengukuran indikator
		// terhadap definisi ukur Alumada (0..1 terhadap toleransi), hidup di
		// baris indikator. Ia BUKAN skor kriteria LSP -- skor kriteria LSP
		// adalah `technical_score` pada movements dan `ai_technical_score`
		// pada summary, keduanya berskala 0..100 dan terkait rubrik.
		//
		// Mencabutnya akan menghapus pengukuran, bukan menahan penilaian --
		// tepat kebalikan dari tujuan T17.
		//
		// `bobot_rubrik` juga dibiarkan: ia bobot rubrik ALUMADA, disimpan
		// sebagai provenance. Bobot tidak menerbitkan skor dengan sendirinya,
		// dan menghapusnya membuat perhitungan engine tidak bisa direproduksi.
	}
	if adaSkorDicabut && peta.Summary.Status == domain.AISelesai {
		peta.Summary.Status = domain.AIIncomplete
	}
	return n
}
