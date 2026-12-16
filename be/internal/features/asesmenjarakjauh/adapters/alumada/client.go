// Package alumada adalah adapter outbound ke server analisis gerakan Alumada.
//
// Ini sengaja adapter, bukan bagian domain: LSP tidak menyimpan kode ML,
// tidak menerima multipart dari klien, dan tidak bergantung pada torch/mediapipe.
// Multipart hanya dipakai di sini (arah keluar), sesuai coding standard §3.
package alumada

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"time"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

// BodyLimit adalah batas ukuran video yang dikirim ke Alumada.
const BodyLimit = 512 << 20

// Client memanggil POST /api/v1/jobs pada server Alumada.
type Client struct {
	baseURL string
	token   string
	http    *http.Client
}

// NewClient merakit client dengan timeout menyesuaikan durasi pipeline
// (analisis 68 detik video memakan ~90 detik di mesin uji).
func NewClient(baseURL, token string) *Client {
	return &Client{
		baseURL: strings.TrimRight(baseURL, "/"),
		token:   token,
		http:    &http.Client{Timeout: 10 * time.Minute},
	}
}

// sidecarResponse memetakan JSON /api/v1/jobs Alumada.
// segmentationBlock adalah blok `segmentation` dari analyzer.
//
// Dinamai (bukan struct anonim) supaya pemetaan detik->frame bisa diuji
// terpisah dari klien HTTP: hash batas (T18) dihitung dari hasil pemetaan ini,
// jadi aturannya harus bisa diuji langsung.
type segmentationBlock struct {
	BoundarySource string          `json:"boundary_source"`
	Movements      []movementBlock `json:"movements"`
}

type movementBlock struct {
	// MovementID adalah nomor urut dari analyzer (1-based). TIDAK dipakai
	// sebagai identitas gerakan LSP: yang dipakai adalah Label (`sN_gM`),
	// karena nomor urut berubah bila segmentasi berubah, sedangkan label
	// menunjuk gerakan yang sama.
	MovementID     int      `json:"movement_id"`
	Start          float64  `json:"start"`
	End            float64  `json:"end"`
	Label          string   `json:"label"`
	Observability  *float64 `json:"observability"`
	EdgeMarginF    *float64 `json:"edge_margin_f"`
	Confidence     float64  `json:"confidence"`
	BoundaryStatus string   `json:"boundary_status"`
}

type sidecarResponse struct {
	Duration float64 `json:"duration"`
	FPS      float64 `json:"fps"`
	Dominant struct {
		Label string `json:"label"`
	} `json:"dominant"`
	Declaration struct {
		Status string `json:"status"`
		Match  bool   `json:"match"`
	} `json:"declaration"`
	Segmentation       *segmentationBlock `json:"segmentation"`
	SegmentationStatus string             `json:"segmentation_status"`
	// Assessment adalah blok engine penilaian, apa adanya. Ada hanya bila
	// assessment_mode=technical_quality dikirim. Objek berisi {"error": ...}
	// berarti engine menolak (rubrik draf, dsb) -- bukan kegagalan analisis.
	Assessment json.RawMessage `json:"assessment"`
	// Provenance: nilai yang benar-benar dipakai sidecar, bukan nilai bawaan
	// LSP. seq_len 128/16 vs 48/8 menghasilkan label berbeda tanpa error, jadi
	// angka ini disimpan apa adanya bersama hasilnya.
	SeqLen       int    `json:"seq_len"`
	Stride       int    `json:"stride"`
	BestEpoch    *int   `json:"best_epoch"`
	ModelVersion string `json:"model_version"`
}

// Analyze mengirim video ke Alumada dan memetakan hasilnya ke tipe domain.
func (c *Client) Analyze(req domain.AnalyzeRequest) (*domain.AnalyzeResult, error) {
	if c.baseURL == "" {
		return nil, domain.ErrAnalyzerUnavailable
	}
	if len(req.VideoBytes) > BodyLimit {
		return nil, fmt.Errorf("video exceeds %d bytes", BodyLimit)
	}

	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, err := mw.CreateFormFile("file", "video.mp4")
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(req.VideoBytes); err != nil {
		return nil, err
	}
	_ = mw.WriteField("declared_series", req.DeclaredSeries)
	_ = mw.WriteField("segmentation", req.SegmentationMode)
	// Diminta eksplisit: tanpa field ini Alumada memakai classification dan
	// tidak menjalankan engine penilaian, sehingga blok `assessment` tidak ada.
	if req.AssessmentMode != "" {
		_ = mw.WriteField("assessment_mode", req.AssessmentMode)
	}
	if len(req.BatasBytes) > 0 {
		bf, err := mw.CreateFormFile("batas", "batas.csv")
		if err != nil {
			return nil, err
		}
		if _, err := bf.Write(req.BatasBytes); err != nil {
			return nil, err
		}
	}
	if err := mw.Close(); err != nil {
		return nil, err
	}

	httpReq, err := http.NewRequestWithContext(context.Background(), http.MethodPost,
		c.baseURL+"/api/v1/jobs", &buf)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", mw.FormDataContentType())
	if c.token != "" {
		httpReq.Header.Set("Authorization", "Bearer "+c.token)
	}

	res, err := c.http.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", domain.ErrAnalyzerUnavailable, err)
	}
	defer res.Body.Close()

	body, err := io.ReadAll(io.LimitReader(res.Body, 64<<20))
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		// 422 dari sidecar berarti PERMINTAANNYA tidak bisa diproses --
		// mis. blok segmentasi tidak lolos invariant F5, atau (pada build
		// lama) rubrik draf ditolak di lapisan HTTP. Keduanya berbeda kelas:
		// yang pertama berarti tidak ada segmentasi yang bisa dipakai,
		// yang kedua berarti segmentasi SUDAH dihitung tetapi penilaiannya
		// ditolak.
		//
		// Body 422 masih bisa memuat blok `segmentation` yang sah (sidecar
		// menulis JSON hasil sebelum menolak). Membuang body berarti membuang
		// pekerjaan yang sudah selesai: segmentasi 19 gerakan hilang, dan job
		// ditandai FAILED padahal analisisnya berhasil. Karena itu body
		// diperiksa dulu; hanya bila ia TIDAK memuat segmentasi yang bisa
		// dipakai, kegagalan diteruskan seperti biasa.
		var tolak sidecarResponse
		if err := json.Unmarshal(body, &tolak); err == nil &&
			tolak.Segmentation != nil && len(tolak.Segmentation.Movements) > 0 {
			if hasil, ok := c.hasilDariPenolakan(&tolak, body); ok {
				return hasil, nil
			}
		}
		return nil, fmt.Errorf("alumada status %d: %s", res.StatusCode, truncate(string(body), 400))
	}

	var out sidecarResponse
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, fmt.Errorf("decode alumada response: %w", err)
	}
	if out.Segmentation == nil {
		return nil, errors.New("alumada response has no segmentation block (segmentation=off?)")
	}

	fps := out.FPS
	if fps <= 0 {
		fps = 30 // asumsi pipeline Alumada: semua video dinormalkan ke 30 fps
	}

	movements := petakanSegmentasi(out.Segmentation, fps)

	// movements.json apa adanya: disimpan sebagai potret yang bisa diperiksa
	// ulang, bukan direkonstruksi dari tipe domain (rekonstruksi kehilangan
	// field yang tidak dipetakan, dan potret yang hilang sebagian tidak bisa
	// dipakai sebagai bukti).
	var movementsJSON []byte
	if out.Segmentation != nil {
		if raw, err := json.Marshal(out.Segmentation); err == nil {
			movementsJSON = raw
		}
	}

	var bestEpoch int
	if out.BestEpoch != nil {
		bestEpoch = *out.BestEpoch
	}

	return &domain.AnalyzeResult{
		Movements:          movements,
		DeclarationStatus:  out.Declaration.Status,
		DominantLabel:      out.Dominant.Label,
		SegmentationStatus: out.SegmentationStatus,
		VideoDurationS:     out.Duration,
		FPS:                fps,
		MovementsJSON:      movementsJSON,
		ModelVersion:       out.ModelVersion,
		SeqLen:             out.SeqLen,
		Stride:             out.Stride,
		BestEpoch:          bestEpoch,
		AssessmentJSON:     out.Assessment,
		AssessmentError:    alasanPenolakanDariBlok(out.Assessment),
	}, nil
}

// hasilDariPenolakan memetakan body non-200 yang MASIH memuat segmentasi.
//
// Hanya berlaku bila segmentasinya sendiri bisa dipakai: klien tidak boleh
// menyelamatkan analisis yang hasilnya tidak lengkap. Yang diselamatkan adalah
// pekerjaan yang SUDAH selesai (segmentasi) ketika lapisan berikutnya
// (penilaian) menolak.
//
// Mengembalikan ok=false bila body tidak memuat penanda penolakan yang bisa
// dibaca; pemanggil lalu meneruskan galat HTTP seperti biasa.
func (c *Client) hasilDariPenolakan(out *sidecarResponse, body []byte) (*domain.AnalyzeResult, bool) {
	fps := out.FPS
	if fps <= 0 {
		fps = 30
	}
	movements := petakanSegmentasi(out.Segmentation, fps)
	if len(movements) == 0 {
		return nil, false
	}

	var movementsJSON []byte
	if raw, err := json.Marshal(out.Segmentation); err == nil {
		movementsJSON = raw
	}

	var bestEpoch int
	if out.BestEpoch != nil {
		bestEpoch = *out.BestEpoch
	}

	// Sebab penolakan diambil dari body. Body 422 lama memakai bentuk
	// {"error":"..."} (string), bukan {"error":{"kind","message"}}. Keduanya
	// dibaca supaya alasan yang terlihat pengguna bukan "status 422" saja.
	alasan := alasanPenolakanDariBlok(out.Assessment)
	if alasan == "" {
		alasan = alasanPenolakanHTTP(body)
	}
	if alasan == "" {
		alasan = "sidecar menolak permintaan (status non-200) setelah segmentasi dihitung"
	}

	return &domain.AnalyzeResult{
		Movements:          movements,
		DeclarationStatus:  out.Declaration.Status,
		DominantLabel:      out.Dominant.Label,
		SegmentationStatus: out.SegmentationStatus,
		VideoDurationS:     out.Duration,
		FPS:                fps,
		MovementsJSON:      movementsJSON,
		ModelVersion:       out.ModelVersion,
		SeqLen:             out.SeqLen,
		Stride:             out.Stride,
		BestEpoch:          bestEpoch,
		AssessmentJSON:     out.Assessment,
		AssessmentError:    alasan,
	}, true
}

// alasanPenolakanDariBlok membaca sebab penolakan engine bila ada.
//
// Dua bentuk yang harus dikenali, karena keduanya berarti "tidak ada skor":
//
//  1. {"error":{"kind","message"}} -- engine berhenti sebelum membentuk
//     laporan (rubrik tidak bisa dimuat, pengukuran tidak bisa dipetakan).
//  2. laporan SAH dengan `ai_technical_score` null dan `penolakan[]` -- engine
//     selesai menghitung tetapi memutuskan tidak menerbitkan skor.
//
// Blok yang menerbitkan skor TIDAK menghasilkan alasan: itu hasil sah, bukan
// penolakan. Membaca hanya bentuk (1) akan membuat penolakan berbentuk (2)
// terlihat seperti laporan normal tanpa skor, sehingga UI menampilkannya
// sebagai "menunggu" alih-alih "rubrik belum memenuhi syarat".
func alasanPenolakanDariBlok(raw []byte) string {
	if len(raw) == 0 {
		return ""
	}
	var b struct {
		Error *struct {
			Kind    string `json:"kind"`
			Message string `json:"message"`
		} `json:"error"`
		Summary struct {
			Status           string   `json:"status"`
			AITechnicalScore *float64 `json:"ai_technical_score"`
			Penolakan        []string `json:"penolakan"`
		} `json:"summary"`
	}
	if err := json.Unmarshal(raw, &b); err != nil {
		return ""
	}

	// Bentuk (1): blok penolakan eksplisit.
	if b.Error != nil {
		kind := strings.TrimSpace(b.Error.Kind)
		msg := strings.TrimSpace(b.Error.Message)
		switch {
		case kind == "" && msg == "":
			return "engine menolak tanpa menyebut jenis atau alasan"
		case kind == "":
			return msg
		case msg == "":
			return "engine menolak dengan jenis " + kind
		default:
			return kind + ": " + msg
		}
	}

	// Bentuk (2): laporan tanpa skor. Skor 0 adalah nilai sah dan TIDAK
	// menghasilkan alasan -- membedakan null dari 0 di sini penting, karena
	// gerakan yang benar-benar buruk tidak boleh terbaca sebagai penolakan.
	if b.Summary.AITechnicalScore != nil {
		return ""
	}
	if len(b.Summary.Penolakan) > 0 {
		return strings.Join(b.Summary.Penolakan, "; ")
	}
	if b.Summary.Status != "" && b.Summary.Status != "completed" {
		return "engine tidak menerbitkan skor (status " + b.Summary.Status + ")"
	}
	return ""
}

// alasanPenolakanHTTP membaca sebab penolakan pada body non-200.
//
// Dua bentuk yang pernah dikirim sidecar: {"error":"..."} (string, build lama)
// dan {"error":{"kind","message"}} (objek, build sekarang). Bentuk string
// dibaca juga karena job lama di database memuat alasan dari bentuk itu, dan
// memetakan ulang keduanya lewat satu fungsi membuat perbandingan antar-job
// tidak bergantung pada versi sidecar yang memprosesnya.
func alasanPenolakanHTTP(body []byte) string {
	var s struct {
		Error json.RawMessage `json:"error"`
	}
	if err := json.Unmarshal(body, &s); err != nil || len(s.Error) == 0 {
		return ""
	}
	var pesan string
	if err := json.Unmarshal(s.Error, &pesan); err == nil {
		return strings.TrimSpace(pesan)
	}
	return alasanPenolakanDariBlok(body)
}

// isGerakanLabel: label sN_gM adalah gerakan; persiapan/transisi/penutupan bukan.
func isGerakanLabel(label string) bool {
	if len(label) < 5 || label[0] != 's' {
		return false
	}
	for i := 1; i < len(label); i++ {
		if label[i] == '_' {
			return i+2 < len(label) && label[i+1] == 'g'
		}
	}
	return false
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "..."
}

// petakanSegmentasi mengubah blok segmentasi analyzer menjadi gerakan domain.
//
// Dipisah dari Analyze supaya pemetaan detik->frame bisa diuji dengan keluaran
// analyzer yang sebenarnya, tanpa server HTTP. Yang diuji di sini penting untuk
// T18: hash batas dihitung dari HASIL pemetaan ini, jadi kesalahan pembulatan
// atau penjepitan akan membuat hash tidak mewakili batas yang dipakai analisis.
//
// Aturan:
//   - detik -> frame dengan pembulatan setengah ke atas (int(d*fps + 0.5)),
//     sama dengan pembulatan analyzer;
//   - rentang yang runtuh (end <= start) diperlebar menjadi satu frame: gerakan
//     berdurasi nol tidak bisa dikanonkan, tetapi membuangnya akan membuat
//     daftar gerakan tidak cocok dengan jumlah yang dilaporkan analyzer;
//   - start dibatasi minimal 0 (detik negatif tidak berarti);
//   - label non-gerakan tetap dipetakan sebagai KindNonGerakan, bukan dibuang:
//     jumlah dan urutannya adalah bagian dari identitas batas.
func petakanSegmentasi(seg *segmentationBlock, fps float64) []domain.AnalyzedMovement {
	if seg == nil {
		return nil
	}
	out := make([]domain.AnalyzedMovement, 0, len(seg.Movements))
	for _, m := range seg.Movements {
		src := domain.BoundaryProposed
		if strings.EqualFold(m.BoundaryStatus, "verified") {
			src = domain.BoundaryVerified
		}
		startF := int(m.Start*fps + 0.5)
		endF := int(m.End*fps + 0.5)
		if startF < 0 {
			startF = 0
		}
		if endF <= startF {
			endF = startF + 1
		}
		kind := domain.KindGerakan
		if !isGerakanLabel(m.Label) {
			kind = domain.KindNonGerakan
		}
		out = append(out, domain.AnalyzedMovement{
			MovementID:     m.Label,
			Kind:           kind,
			StartFrame:     startF,
			EndFrame:       endF,
			StartS:         m.Start,
			EndS:           m.End,
			BoundarySource: src,
			Observability:  m.Observability,
			EdgeMarginF:    m.EdgeMarginF,
		})
	}
	return out
}
