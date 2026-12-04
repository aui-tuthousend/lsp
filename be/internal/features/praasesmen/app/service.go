package app

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"lsp/internal/features/praasesmen/domain"
	"lsp/internal/platform/database"
	"lsp/internal/platform/events"
	"lsp/internal/platform/id"
)

// signatureTTL adalah masa berlaku token QR verifikasi FR.AK.07.
const signatureTTL = 24 * time.Hour

// eventAK07Accepted dipublikasikan ke topic user asesi setelah FR.AK.07
// diverifikasi via QR (form_signatures -> dipakai).
const eventAK07Accepted = "praasesmen.ak07.accepted"

type Service struct {
	repo domain.Repository
	tx   *database.TxManager
	bus  events.Bus
}

func NewService(repo domain.Repository, tx *database.TxManager, bus events.Bus) *Service {
	return &Service{repo: repo, tx: tx, bus: bus}
}

// --- Helpers ---

// newCode menghasilkan kode form FR.AK.07, mis. AK07-20251203-AB12CD.
func newCode() string {
	return fmt.Sprintf("AK07-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
}

// newAppealCode menghasilkan kode form FR.AK.04, mis. AK04-20251203-AB12CD.
func newAppealCode() string {
	return fmt.Sprintf("AK04-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
}

// newPlanCode menghasilkan kode form FR.MAPA.01, mis. MAPA01-20251203-AB12CD.
func newPlanCode() string {
	return fmt.Sprintf("MAPA01-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
}

// applicationInfo memetakan konteks permohonan menjadi info tampilan (read-only).
func applicationInfo(c domain.ApplicationContext) domain.ApplicationInfo {
	return domain.ApplicationInfo{
		SchemaID:      c.SchemaID,
		SchemaName:    c.SchemaName,
		SchemaCode:    c.SchemaCode,
		AsesiName:     c.AsesiName,
		DataCreatedAt: c.DataCreatedAt,
	}
}

// signatureOwnedBy memastikan user berhak atas token sesuai perannya: asesi
// pemilik permohonan, atau asesor yang di-plotting.
func signatureOwnedBy(role string, app domain.ApplicationContext, userID string) bool {
	switch role {
	case domain.SignatureRoleAsesi:
		return app.UserID == userID
	case domain.SignatureRoleAsesor:
		return app.AsesorID != nil && *app.AsesorID == userID
	default:
		return false
	}
}

func newToken() (raw string, hash string, err error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", "", err
	}
	raw = base64.RawURLEncoding.EncodeToString(buf)
	return raw, hashToken(raw), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func (s *Service) publishAccepted(ctx context.Context, app domain.ApplicationContext, applicationID string) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{
		"application_id": applicationID,
		"status":         string(domain.StatusAccepted),
	})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID)}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventAK07Accepted, Data: payload})
	}
}
