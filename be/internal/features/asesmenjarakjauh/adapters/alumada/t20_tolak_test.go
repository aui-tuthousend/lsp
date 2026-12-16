package alumada

// T20: klien tidak boleh membuang segmentasi ketika sidecar menolak di lapisan
// HTTP.
//
// Sidecar versi sekarang membalas 200 dengan laporan `incomplete`, jadi jalur
// ini tidak lagi terpicu oleh rubrik draf. Tetapi 422 masih bisa datang dari
// permintaan yang tidak lolos invariant (mis. blok segmentasi tidak sah), dan
// build sidecar lama membalas 422 untuk rubrik draf. Dalam kedua kasus body
// bisa memuat blok `segmentation` yang SUDAH dihitung -- dan membuangnya
// berarti menghapus pekerjaan yang selesai.

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func klienUji(t *testing.T, status int, body string) *Client {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(srv.Close)
	return NewClient(srv.URL, "")
}

func permintaanUji() domain.AnalyzeRequest {
	return domain.AnalyzeRequest{
		VideoBytes:       []byte("bukan-video-nyata-tapi-cukup"),
		DeclaredSeries:   "seri4",
		SegmentationMode: "propose",
		AssessmentMode:   "technical_quality",
	}
}

// body422RubrikDraf meniru build sidecar lama: menolak di HTTP, tetapi JSON
// tetap memuat segmentasi yang sudah dihitung.
const body422RubrikDraf = `{
  "error": {"kind":"rubric_rejected","message":"rubrik seri4 berstatus 'draf'"},
  "fps": 30,
  "duration": 40.2,
  "segmentation_status": "segmentation_proposed",
  "declaration": {"status":"cocok"},
  "dominant": {"label":"s4_g1"},
  "segmentation": {"movements": [
    {"movement_id":1,"label":"s4_g1","start":1.0,"end":4.0,"confidence":0.9,"boundary_status":"PROPOSED"},
    {"movement_id":2,"label":"s4_g2","start":6.0,"end":9.5,"confidence":0.88,"boundary_status":"PROPOSED"}
  ]}
}`

func TestAnalyzeMenolakRubrikTidakMembuangSegmentasi(t *testing.T) {
	c := klienUji(t, http.StatusUnprocessableEntity, body422RubrikDraf)
	hasil, err := c.Analyze(permintaanUji())
	if err != nil {
		t.Fatalf("segmentasi dibuang padahal body memuatnya: %v", err)
	}
	if len(hasil.Movements) != 2 {
		t.Fatalf("gerakan = %d, mau 2", len(hasil.Movements))
	}
	// Alasan penolakan harus terbaca, bukan kosong: pengguna perlu tahu bahwa
	// yang gagal adalah penilaian, bukan analisisnya.
	if hasil.AssessmentError == "" {
		t.Error("alasan penolakan kosong")
	}
	if !containsStr(hasil.AssessmentError, "draf") {
		t.Errorf("alasan %q tidak menyebut sebabnya", hasil.AssessmentError)
	}
	// Penyimpanan hash T18 membutuhkan MovementsJSON yang sah.
	var probe map[string]any
	if err := json.Unmarshal(hasil.MovementsJSON, &probe); err != nil {
		t.Errorf("MovementsJSON tidak sah: %v", err)
	}
}

// body422tanpaSegmentasi: penolakan murni -- tidak ada gerakan untuk
// diselamatkan. Job HARUS gagal, karena tidak ada analisis yang bisa dipakai.
const body422tanpaSegmentasi = `{"error":"video tidak bisa dibaca"}`

func TestAnalyzeTanpaSegmentasiTetapGagal(t *testing.T) {
	c := klienUji(t, http.StatusUnprocessableEntity, body422tanpaSegmentasi)
	if _, err := c.Analyze(permintaanUji()); err == nil {
		t.Fatal("penolakan tanpa segmentasi seharusnya menggagalkan job")
	}
}

// body422segmentationKosong: ada kunci `segmentation` tetapi tanpa gerakan.
// Ini bukan hasil yang bisa dipakai -- menyelamatkannya akan menyimpan job
// "berhasil" yang isinya nol gerakan.
const body422segmentationKosong = `{
  "error":{"kind":"no_segments","message":"tidak ada gerakan terdeteksi"},
  "fps":30,
  "segmentation":{"movements":[]}
}`

func TestAnalyzeSegmentasiKosongTetapGagal(t *testing.T) {
	c := klienUji(t, http.StatusUnprocessableEntity, body422segmentationKosong)
	if _, err := c.Analyze(permintaanUji()); err == nil {
		t.Fatal("segmentasi kosong tidak boleh dianggap berhasil")
	}
}

// Galat server murni (500 tanpa JSON yang bisa dibaca) harus tetap gagal.
func TestAnalyzeGalatServerTetapGagal(t *testing.T) {
	c := klienUji(t, http.StatusInternalServerError, `bukan json`)
	if _, err := c.Analyze(permintaanUji()); err == nil {
		t.Fatal("500 tanpa segmentasi seharusnya menggagalkan job")
	}
}

// 200 dengan laporan penuh: jalur normal tidak berubah.
func TestAnalyzeSuksesMenetapkanStatusPenilaian(t *testing.T) {
	body := `{
	  "fps": 30, "duration": 40.0,
	  "segmentation_status": "segmentation_proposed",
	  "declaration": {"status":"cocok"}, "dominant": {"label":"s4_g1"},
	  "segmentation": {"movements":[
	    {"movement_id":1,"label":"s4_g1","start":1.0,"end":4.0,"confidence":0.9,"boundary_status":"PROPOSED"}
	  ]},
	  "assessment": {"summary":{"status":"incomplete","ai_technical_score":null,
	    "penolakan":["rubrik draf"]}}
	}`
	c := klienUji(t, http.StatusOK, body)
	hasil, err := c.Analyze(permintaanUji())
	if err != nil {
		t.Fatalf("analyze: %v", err)
	}
	if len(hasil.Movements) != 1 {
		t.Fatalf("gerakan = %d", len(hasil.Movements))
	}
	// Laporan tanpa skor tetap menghasilkan alasan; itu yang dipakai
	// mengklasifikasikan status penilaian sebagai "ditolak".
	if hasil.AssessmentError == "" {
		t.Error("laporan tanpa skor seharusnya menetapkan alasan penolakan")
	}
}

func containsStr(s, sub string) bool {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return true
		}
	}
	return false
}
