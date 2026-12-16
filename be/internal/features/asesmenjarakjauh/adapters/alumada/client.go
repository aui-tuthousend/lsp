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
	Segmentation *struct {
		BoundarySource string `json:"boundary_source"`
		Movements      []struct {
			MovementID     int      `json:"movement_id"`
			Start          float64  `json:"start"`
			End            float64  `json:"end"`
			Label          string   `json:"label"`
			Observability  *float64 `json:"observability"`
			EdgeMarginF    *float64 `json:"edge_margin_f"`
			Confidence     float64  `json:"confidence"`
			BoundaryStatus string   `json:"boundary_status"`
		} `json:"movements"`
	} `json:"segmentation"`
	SegmentationStatus string `json:"segmentation_status"`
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

	movements := make([]domain.AnalyzedMovement, 0, len(out.Segmentation.Movements))
	for _, m := range out.Segmentation.Movements {
		src := domain.BoundaryProposed
		if strings.EqualFold(m.BoundaryStatus, "verified") {
			src = domain.BoundaryVerified
		}
		// Alumada melaporkan detik; simpan frame agar F1@14f bisa dibandingkan.
		startF := int(m.Start*fps + 0.5)
		endF := int(m.End*fps + 0.5)
		if endF <= startF {
			endF = startF + 1
		}
		kind := domain.KindGerakan
		if !isGerakanLabel(m.Label) {
			kind = domain.KindNonGerakan
		}
		movements = append(movements, domain.AnalyzedMovement{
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
	}, nil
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
