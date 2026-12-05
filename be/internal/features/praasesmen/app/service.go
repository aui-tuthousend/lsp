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

// eventStepSigned dipublikasikan setelah satu pihak memverifikasi QR sebuah step
// pra-asesmen (asesi/asesor), agar sisi lain menyegarkan status secara realtime.
const eventStepSigned = "praasesmen.step.signed"

// eventFormSaved dipublikasikan setelah draf sebuah step pra-asesmen disimpan,
// agar pihak lawan (asesi/asesor) menyegarkan tampilannya tanpa reload manual.
const eventFormSaved = "praasesmen.form.saved"

// eventPreAssessmentApproved dipublikasikan saat pra-asesmen disetujui (seluruh
// step approval selesai dua pihak) — masuk ke dashboard validator.
const eventPreAssessmentApproved = "praasesmen.approved"

// eventPreAssessmentValidated dipublikasikan saat validator menetapkan keputusan
// (VALIDATED/REJECTED) atas pra-asesmen, agar asesi/asesor/validator menyegarkan.
const eventPreAssessmentValidated = "praasesmen.validated"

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

// newAgreementCode menghasilkan kode form FR.AK.01, mis. AK01-20251203-AB12CD.
func newAgreementCode() string {
	return fmt.Sprintf("AK01-%s-%s", time.Now().Format("20060102"), strings.ToUpper(id.New()[:6]))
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

// maskSignatureTokens menghapus token mentah (QR) bila pemanggil bukan pihak
// yang berhak menandatangani (asesi pemilik / asesor yang di-plotting) — mis.
// validator atau staff — sehingga token hanya terekspos ke penandatangan.
func maskSignatureTokens(status domain.StepSignatureStatus, app domain.ApplicationContext, userID string) domain.StepSignatureStatus {
	isAsesi := app.UserID == userID
	isAsesor := app.AsesorID != nil && *app.AsesorID == userID
	if !isAsesi && !isAsesor {
		status.AsesiToken = nil
		status.AsesorToken = nil
	}
	return status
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

// setStepToken mengisi token mentah (QR) pada status sesuai peran.
func setStepToken(status *domain.StepSignatureStatus, role string, token *string) {
	if role == domain.SignatureRoleAsesi {
		status.AsesiToken = token
	} else {
		status.AsesorToken = token
	}
}

// ensureStepSignatures memastikan tersedia 2 token QR pending (asesi + asesor)
// untuk sebuah step, secara idempoten: bila sebuah peran sudah punya token
// pending yang masih berlaku, token itu dipakai ulang (tidak diterbitkan ulang);
// token baru hanya dibuat saat peran tersebut belum menandatangani dan belum
// punya token aktif. Token mentah disimpan di token_plain agar QR bisa
// ditampilkan ulang tanpa menerbitkan token baru.
func (s *Service) ensureStepSignatures(ctx context.Context, applicationID, entity string) (domain.StepSignatureStatus, error) {
	now := time.Now().UTC()
	status := domain.StepSignatureStatus{}
	err := s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
		sigs, err := s.repo.ListSignaturesByEntity(txCtx, applicationID, entity)
		if err != nil {
			return err
		}
		usedByRole := map[string]bool{}
		pendingByRole := map[string]domain.Signature{}
		for _, sig := range sigs {
			switch sig.Status {
			case domain.SignatureStatusUsed:
				usedByRole[sig.Role] = true
			case domain.SignatureStatusPending:
				if now.Before(sig.ExpiresAt) {
					// ListSignaturesByEntity urut created_at, jadi entri terakhir
					// adalah token pending terbaru.
					pendingByRole[sig.Role] = sig
				}
			}
		}
		expires := now.Add(signatureTTL)
		for _, role := range []string{domain.SignatureRoleAsesi, domain.SignatureRoleAsesor} {
			if usedByRole[role] {
				continue
			}
			if sig, ok := pendingByRole[role]; ok && sig.TokenPlain != nil {
				setStepToken(&status, role, sig.TokenPlain)
				continue
			}
			raw, hash, err := newToken()
			if err != nil {
				return err
			}
			if err := s.repo.RevokeActiveSignatures(txCtx, applicationID, entity, role, now); err != nil {
				return err
			}
			token := raw
			if err := s.repo.CreateSignature(txCtx, domain.Signature{
				ID:            id.New(),
				ApplicationID: applicationID,
				Entity:        entity,
				Role:          role,
				TokenHash:     hash,
				TokenPlain:    &token,
				Status:        domain.SignatureStatusPending,
				ExpiresAt:     expires,
			}); err != nil {
				return err
			}
			setStepToken(&status, role, &token)
		}
		status.AsesiScanned = usedByRole[domain.SignatureRoleAsesi]
		status.AsesorScanned = usedByRole[domain.SignatureRoleAsesor]
		return nil
	})
	if err != nil {
		return domain.StepSignatureStatus{}, err
	}
	return status, nil
}

// stepSignatureStatus membaca status tanda tangan (tanpa efek samping). Token
// mentah token pending yang masih berlaku disertakan agar QR bisa ditampilkan
// ulang.
func (s *Service) stepSignatureStatus(ctx context.Context, applicationID, entity string) (domain.StepSignatureStatus, error) {
	sigs, err := s.repo.ListSignaturesByEntity(ctx, applicationID, entity)
	if err != nil {
		return domain.StepSignatureStatus{}, err
	}
	now := time.Now().UTC()
	status := domain.StepSignatureStatus{}
	for _, sig := range sigs {
		switch sig.Status {
		case domain.SignatureStatusUsed:
			switch sig.Role {
			case domain.SignatureRoleAsesi:
				status.AsesiScanned = true
			case domain.SignatureRoleAsesor:
				status.AsesorScanned = true
			}
		case domain.SignatureStatusPending:
			if now.Before(sig.ExpiresAt) && sig.TokenPlain != nil {
				setStepToken(&status, sig.Role, sig.TokenPlain)
			}
		}
	}
	return status, nil
}

// stepFullySigned melaporkan apakah sebuah step sudah ditandatangani kedua pihak.
func (s *Service) stepFullySigned(ctx context.Context, applicationID, entity string) (bool, error) {
	status, err := s.stepSignatureStatus(ctx, applicationID, entity)
	if err != nil {
		return false, err
	}
	return status.AsesiScanned && status.AsesorScanned, nil
}

// roleSigned melaporkan apakah peran tertentu sudah memakai tokennya (ttd).
func roleSigned(sigs []domain.Signature, role string) bool {
	for _, sig := range sigs {
		if sig.Role == role && sig.Status == domain.SignatureStatusUsed {
			return true
		}
	}
	return false
}

// assertSignerOrder menegakkan urutan tanda tangan: asesi hanya boleh setelah
// asesor menandatangani entity yang sama.
func (s *Service) assertSignerOrder(ctx context.Context, signature domain.Signature) error {
	if signature.Role != domain.SignatureRoleAsesi {
		return nil
	}
	sigs, err := s.repo.ListSignaturesByEntity(ctx, signature.ApplicationID, signature.Entity)
	if err != nil {
		return err
	}
	if !roleSigned(sigs, domain.SignatureRoleAsesor) {
		return domain.ErrSignerOrder
	}
	return nil
}

// publishStepSigned memberi tahu asesi & asesor bahwa sebuah step baru saja
// ditandatangani salah satu pihak (realtime via SSE).
func (s *Service) publishStepSigned(ctx context.Context, app domain.ApplicationContext, applicationID, entity string) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{"application_id": applicationID, "entity": entity})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID)}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventStepSigned, Data: payload})
	}
}

// publishFormSaved memberi tahu pihak lawan bahwa draf sebuah step pra-asesmen
// baru saja disimpan, agar tampilannya ikut ter-refresh tanpa reload. Event
// hanya dikirim ke pihak selain penyimpan (penyimpan sudah memakai respons
// mutasinya sendiri, jadi tidak perlu refetch).
func (s *Service) publishFormSaved(ctx context.Context, app domain.ApplicationContext, applicationID, entity, saverUserID string) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{"application_id": applicationID, "entity": entity})
	if err != nil {
		return
	}
	saverTopic := events.UserTopic(saverUserID)
	topics := []string{events.UserTopic(app.UserID)}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		if topic == saverTopic {
			continue
		}
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventFormSaved, Data: payload})
	}
}

// publishPreAssessmentApproved memberi tahu asesi, asesor, dan validator bahwa
// pra-asesmen telah disetujui (masuk dashboard validator).
func (s *Service) publishPreAssessmentApproved(ctx context.Context, app domain.ApplicationContext, applicationID string) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{"application_id": applicationID})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID), events.RoleTopic("validator")}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventPreAssessmentApproved, Data: payload})
	}
}

// publishPreAssessmentValidated memberi tahu asesi, asesor, dan validator bahwa
// validator telah menetapkan keputusan validasi atas pra-asesmen.
func (s *Service) publishPreAssessmentValidated(ctx context.Context, app domain.ApplicationContext, applicationID string, valid bool) {
	if s.bus == nil {
		return
	}
	payload, err := json.Marshal(map[string]any{"application_id": applicationID, "valid": valid})
	if err != nil {
		return
	}
	topics := []string{events.UserTopic(app.UserID), events.RoleTopic("validator")}
	if app.AsesorID != nil {
		topics = append(topics, events.UserTopic(*app.AsesorID))
	}
	for _, topic := range topics {
		_ = s.bus.Publish(ctx, events.Event{Topic: topic, Type: eventPreAssessmentValidated, Data: payload})
	}
}

// approvePreAssessmentIfComplete menandai pre_assessments ACCEPTED bila seluruh
// step approval sudah ditandatangani kedua pihak, lalu memancarkan event.
func (s *Service) approvePreAssessmentIfComplete(ctx context.Context, app domain.ApplicationContext, applicationID string) error {
	accepted, err := s.repo.SyncPreAssessmentAccepted(ctx, applicationID)
	if err != nil {
		return err
	}
	if accepted {
		s.publishPreAssessmentApproved(ctx, app, applicationID)
	}
	return nil
}
