package app

import (
	"context"
	"fmt"
	"math/rand"
	"time"

	"lsp/internal/features/apl01/domain"
)

// devDummyFileURL adalah awalan URL dokumen dummy yang dipakai generator dev.
// Tidak divalidasi formatnya oleh backend; hanya perlu non-kosong.
const devDummyFileURL = "dev/dummy"

// PraAsesmenDevSeeder membuat draf pra-asesmen awal atas nama asesor (dev).
// Diimplementasikan oleh modul praasesmen dan dipakai generator dev saat target
// bernilai pra_asesmen.
type PraAsesmenDevSeeder interface {
	SeedDevDrafts(ctx context.Context, applicationID, asesorID string) error
}

// Apl02DevSeeder membuat & mengajukan asesmen mandiri (APL-02) untuk sebuah
// permohonan agar tampil di antrian plotting asesor manager sertifikasi
// (antrian manager bersumber dari APL-02). Diimplementasikan oleh modul apl02.
type Apl02DevSeeder interface {
	DevSeedSubmittedAssessment(ctx context.Context, applicationID, asesiID string) error
	// DevApproveAssessment mensimulasikan penilaian per unit + persetujuan
	// (ttd QR) asesor atas APL-02 sehingga asesor langsung di tahap pra-asesmen.
	DevApproveAssessment(ctx context.Context, applicationID, asesorID string) error
}

// Target akhir generator dev.
const (
	// DevTargetAsesorAssigned berhenti setelah asesor ditugaskan & menerima.
	DevTargetAsesorAssigned = "asesor_assigned"
	// DevTargetPraAsesmen berlanjut membuat draf pra-asesmen (D3).
	DevTargetPraAsesmen = "pra_asesmen"
)

// DevGenerateCommand membawa parameter generator permohonan APL-01 (dev).
type DevGenerateCommand struct {
	AsesiID               string
	CertificationSchemaID string
	Purpose               domain.Purpose
	TukTypeID             string
	TukID                 string
	// AsesorID adalah asesor yang ditugaskan (kandidat untuk TUK jadwal).
	AsesorID string
	// Target menentukan seberapa jauh alur dijalankan.
	Target string
	// OperatorID adalah user yang menjalankan generator (dipakai sebagai
	// VerifiedBy pada keputusan admin dan AssignedBy pada penugasan asesor).
	OperatorID string
}

// DevGenerateResult merangkum permohonan yang baru dibuat generator.
type DevGenerateResult struct {
	ApplicationID    string
	Code             string
	Status           string
	VerifyToken      string
	AsesorID         string
	AssignmentID     string
	AssignmentStatus string
}

// DevGenerate membuat permohonan APL-01 lengkap secara programatik untuk
// keperluan development: draft -> data -> dokumen (dummy) -> jadwal -> submit ->
// verifikasi QR (otomatis) -> disetujui admin. Hasil akhir: status APPROVED.
//
// Catatan: dokumen memakai file_url dummy dan QR diverifikasi otomatis (anonim).
func (s *Service) DevGenerate(ctx context.Context, cmd DevGenerateCommand) (DevGenerateResult, error) {
	// 1. Draft (atau lanjutkan draft aktif milik asesi).
	draft, err := s.CreateOrGetDraft(ctx, cmd.AsesiID)
	if err != nil {
		return DevGenerateResult{}, err
	}
	applicationID := draft.Application.ID

	// 2. Data sertifikasi: skema + tujuan + jenis TUK.
	tukTypeID := cmd.TukTypeID
	if _, err := s.PutData(ctx, PutDataCommand{
		ApplicationID:         applicationID,
		CertificationSchemaID: cmd.CertificationSchemaID,
		Purpose:               cmd.Purpose,
		TukTypeID:             &tukTypeID,
	}); err != nil {
		return DevGenerateResult{}, err
	}

	// 3. Bukti kelengkapan: isi semua dokumen wajib dengan file_url dummy.
	documentTypeIDs, err := s.repo.ListSchemaRequiredDocumentTypes(ctx, cmd.CertificationSchemaID)
	if err != nil {
		return DevGenerateResult{}, err
	}
	items := make([]DocumentItem, 0, len(documentTypeIDs))
	for _, documentTypeID := range documentTypeIDs {
		fileURL := fmt.Sprintf("%s/%s.pdf", devDummyFileURL, documentTypeID)
		items = append(items, DocumentItem{DocumentTypeID: documentTypeID, FileURL: &fileURL})
	}
	if _, err := s.PutDocuments(ctx, PutDocumentsCommand{ApplicationID: applicationID, Items: items}); err != nil {
		return DevGenerateResult{}, err
	}

	// 4. Jadwal asesmen (TUK wajib; tanggal jauh ke depan agar tidak bentrok).
	tukID := cmd.TukID
	if _, err := s.PutSchedule(ctx, PutScheduleCommand{
		ApplicationID: applicationID,
		IsOnline:      false,
		ScheduledDate: devScheduleDate(),
		TukID:         &tukID,
	}); err != nil {
		return DevGenerateResult{}, err
	}

	// 5. Submit -> terbitkan token QR.
	submitted, err := s.Submit(ctx, applicationID, "")
	if err != nil {
		return DevGenerateResult{}, err
	}

	// 6. Verifikasi QR otomatis (anonim) -> status SUBMITTED.
	if _, err := s.Verify(ctx, "", submitted.VerifyToken, nil, nil); err != nil {
		return DevGenerateResult{}, err
	}

	// 7. Setujui oleh admin -> status APPROVED.
	approved, err := s.Decide(ctx, DecideCommand{
		ApplicationID: applicationID,
		Decision:      domain.StatusApproved,
		VerifiedBy:    cmd.OperatorID,
	})
	if err != nil {
		return DevGenerateResult{}, err
	}

	result := DevGenerateResult{
		ApplicationID: applicationID,
		Code:          approved.Application.Code,
		Status:        string(approved.Application.Status),
		VerifyToken:   submitted.VerifyToken,
	}

	// 8. Ajukan asesmen mandiri (APL-02) agar permohonan tampil di antrian
	// plotting asesor manager sertifikasi (antrian bersumber dari APL-02).
	if s.apl02Seeder == nil {
		return DevGenerateResult{}, domain.ErrIncomplete
	}
	if err := s.apl02Seeder.DevSeedSubmittedAssessment(ctx, applicationID, cmd.AsesiID); err != nil {
		return DevGenerateResult{}, err
	}

	// Target "sampai penugasan asesor" berhenti di sini: asesor ditugaskan
	// secara manual oleh manager sertifikasi lewat UI-nya.
	if cmd.Target != DevTargetPraAsesmen {
		return result, nil
	}

	// Target pra_asesmen memerlukan asesor (draf dibuat atas nama asesor tsb).
	if cmd.AsesorID == "" {
		return DevGenerateResult{}, domain.ErrAsesorRequired
	}

	// 9. Tugaskan asesor (assign) lalu terima otomatis atas nama asesor.
	assigned, err := s.AssignAsesor(ctx, AssignAsesorCommand{
		ApplicationID: applicationID,
		AsesorID:      cmd.AsesorID,
		AssignedBy:    cmd.OperatorID,
	})
	if err != nil {
		return DevGenerateResult{}, err
	}
	if assigned.Assignment == nil {
		return DevGenerateResult{}, domain.ErrAsesorNotEligible
	}
	accepted, err := s.RespondAssignment(ctx, RespondAssignmentCommand{
		AssignmentID: assigned.Assignment.ID,
		AsesorID:      cmd.AsesorID,
		Accept:        true,
	})
	if err != nil {
		return DevGenerateResult{}, err
	}
	result.AsesorID = cmd.AsesorID
	result.AssignmentID = assigned.Assignment.ID
	if accepted.Assignment != nil {
		result.AssignmentStatus = accepted.Assignment.Status
	}

	// 10. Simulasi penilaian & persetujuan asesor atas APL-02: nilai seluruh unit
	// (sesuai), ambil keputusan Setuju, lalu ttd QR — sehingga status APL-02
	// APPROVED dan asesor langsung berada di tahap pra-asesmen (bukan lagi
	// menilai APL-02).
	if err := s.apl02Seeder.DevApproveAssessment(ctx, applicationID, cmd.AsesorID); err != nil {
		return DevGenerateResult{}, err
	}

	// 11. Draf pra-asesmen: potensi + AK.07 + AK.01 + MAPA.
	if s.praSeeder == nil {
		return DevGenerateResult{}, domain.ErrIncomplete
	}
	if err := s.praSeeder.SeedDevDrafts(ctx, applicationID, cmd.AsesorID); err != nil {
		return DevGenerateResult{}, err
	}
	return result, nil
}

// devScheduleDate memilih tanggal jadwal di masa depan dengan offset acak agar
// permohonan berturut-turut untuk asesi yang sama jarang bentrok tanggal.
func devScheduleDate() time.Time {
	offset := 30 + rand.Intn(300)
	return time.Now().UTC().AddDate(0, 0, offset)
}
