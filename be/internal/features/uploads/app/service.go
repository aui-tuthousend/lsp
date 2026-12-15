package app

import (
	"context"
	"errors"
	"fmt"
	"time"

	"lsp/internal/platform/id"
	"lsp/internal/platform/storage"
)

var (
	ErrStorageUnavailable   = errors.New("object storage is not configured")
	ErrInvalidPurpose       = errors.New("invalid upload purpose")
	ErrInvalidContentType   = errors.New("content type not allowed for this purpose")
	ErrDocumentTypeNotFound = errors.New("document type not found")
	// ErrMissingUserID: purpose ber-prefix user dipanggil tanpa identitas pemilik.
	ErrMissingUserID = errors.New("user id is required for this upload purpose")
)

const uploadURLExpiry = 10 * time.Minute

// allowedTypes memetakan purpose (nama field dokumen) ke content-type yang
// diizinkan beserta ekstensi file.
var allowedTypes = map[string]map[string]string{
	"photo":          {"image/jpeg": "jpg", "image/png": "png"},
	"ktp_file":       {"application/pdf": "pdf"},
	"cv_file":        {"application/pdf": "pdf"},
	"npwp_file":      {"application/pdf": "pdf"},
	"signature_file": {"image/jpeg": "jpg", "image/png": "png"},
	"document":       {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"},
	// berkas bukti asesmen mandiri (APL-02).
	"evidence": {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"},
	// video observasi demonstrasi (asesmen jarak jauh). Key berbentuk
	// uploads/video/<user_id>/<YYYY>/<MM>/<uuid>.<ext> — dijaga domain
	// asesmenjarakjauh.ValidasiObjectKeyVideo.
	"video": {
		"video/mp4": "mp4", "video/quicktime": "mov",
		"video/webm": "webm", "video/x-matroska": "mkv",
	},
	// CSV batas gerakan yang diunggah asesor untuk mode segmentation=manual.
	"batas": {"text/csv": "csv", "application/csv": "csv"},
}

// userScopedPurpose menandai purpose yang object key-nya wajib memuat user ID
// pemilik. Ini yang menutup celah IDOR: tanpa segmen user, satu asesi bisa
// merujuk objek milik asesi lain.
//
// Hanya 'video' yang user-scoped. Purpose lama (photo, ktp_file, dst) dipertahankan
// berbentuk uploads/<purpose>/<YYYY>/<MM>/<uuid>.<ext> karena key lama sudah
// tersimpan di baris apl01/apl02; mengubah bentuknya akan memutus referensi
// yang ada tanpa migrasi data. Perbaikan untuk purpose lama butuh migrasi
// tersendiri, bukan perubahan senyap di sini.
var userScopedPurpose = map[string]bool{
	"video": true,
}

// DocumentTypeResolver mengambil daftar MIME yang diizinkan untuk sebuah jenis
// dokumen. Dipakai untuk menegakkan aturan tipe berkas pada purpose 'document'.
// `found` false menandakan jenis dokumen tidak ada; error dipakai untuk
// kegagalan infrastruktur (mis. koneksi DB).
type DocumentTypeResolver interface {
	AllowedMimeTypes(ctx context.Context, documentTypeID string) (allowed []string, found bool, err error)
}

// Service membuat presigned URL agar file diunggah langsung dari client ke
// object storage; backend hanya menyimpan object key-nya.
type Service struct {
	storage  storage.ObjectStorage
	docTypes DocumentTypeResolver
}

func NewService(storage storage.ObjectStorage, docTypes DocumentTypeResolver) *Service {
	return &Service{storage: storage, docTypes: docTypes}
}

type PresignCommand struct {
	Purpose        string
	ContentType    string
	DocumentTypeID *string
	// UserID wajib untuk purpose ber-prefix user (video). Kosong = 400.
	UserID string
}

type PresignResult struct {
	ObjectKey string
	UploadURL string
	ExpiresIn int
}

func (s *Service) Presign(ctx context.Context, cmd PresignCommand) (PresignResult, error) {
	types, ok := allowedTypes[cmd.Purpose]
	if !ok {
		return PresignResult{}, ErrInvalidPurpose
	}
	ext, ok := types[cmd.ContentType]
	if !ok {
		return PresignResult{}, ErrInvalidContentType
	}
	// purpose 'document' dibatasi lebih lanjut oleh tipe berkas jenis dokumen.
	if cmd.Purpose == "document" && cmd.DocumentTypeID != nil && *cmd.DocumentTypeID != "" {
		if err := s.checkDocumentType(ctx, *cmd.DocumentTypeID, cmd.ContentType); err != nil {
			return PresignResult{}, err
		}
	}
	if s.storage == nil {
		return PresignResult{}, ErrStorageUnavailable
	}
	if userScopedPurpose[cmd.Purpose] {
		if cmd.UserID == "" {
			return PresignResult{}, ErrMissingUserID
		}
		objectKey := fmt.Sprintf("uploads/%s/%s/%s/%s.%s",
			cmd.Purpose, cmd.UserID, time.Now().UTC().Format("2006/01"), id.New(), ext)
		url, err := s.storage.PresignedPutURL(ctx, objectKey, cmd.ContentType, uploadURLExpiry)
		if err != nil {
			return PresignResult{}, err
		}
		return PresignResult{ObjectKey: objectKey, UploadURL: url, ExpiresIn: int(uploadURLExpiry.Seconds())}, nil
	}
	objectKey := fmt.Sprintf("uploads/%s/%s/%s.%s", cmd.Purpose, time.Now().UTC().Format("2006/01"), id.New(), ext)
	url, err := s.storage.PresignedPutURL(ctx, objectKey, cmd.ContentType, uploadURLExpiry)
	if err != nil {
		return PresignResult{}, err
	}
	return PresignResult{ObjectKey: objectKey, UploadURL: url, ExpiresIn: int(uploadURLExpiry.Seconds())}, nil
}

// checkDocumentType memastikan content type termasuk tipe yang diizinkan jenis
// dokumen. Bila resolver tidak tersedia, aturan dilewati (allowlist global tetap berlaku).
func (s *Service) checkDocumentType(ctx context.Context, documentTypeID, contentType string) error {
	if s.docTypes == nil {
		return nil
	}
	allowed, found, err := s.docTypes.AllowedMimeTypes(ctx, documentTypeID)
	if err != nil {
		return err
	}
	if !found {
		return ErrDocumentTypeNotFound
	}
	for _, mime := range allowed {
		if mime == contentType {
			return nil
		}
	}
	return ErrInvalidContentType
}
