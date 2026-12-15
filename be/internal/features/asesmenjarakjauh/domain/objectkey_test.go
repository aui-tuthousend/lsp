package domain_test

import (
	"errors"
	"testing"

	"lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/id"
)

func TestValidasiObjectKeyVideo(t *testing.T) {
	const me = "B72whMFEm4JEmDuu3hEmt7"
	const other = "ZZZwhMFEm4JEmDuu3hEmtZ"
	valid := domain.ObjectKeyVideoPrefix + me + "/2026/12/" + id.New() + ".mp4"

	tests := []struct {
		name    string
		key     string
		userID  string
		wantErr error
	}{
		{"bentuk sah milik sendiri", valid, me, nil},

		// Bentuk salah -> 400.
		{"prefix salah", "uploads/evidence/2026/12/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"bukan uploads", "video/2026/12/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"segmen kurang", domain.ObjectKeyVideoPrefix + me + "/2026/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"segmen lebih", domain.ObjectKeyVideoPrefix + me + "/2026/12/x/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"kosong", "", me, domain.ErrInvalidObjectKey},
		{"tahun bukan 4 digit", domain.ObjectKeyVideoPrefix + me + "/26/12/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"bulan bukan 2 digit", domain.ObjectKeyVideoPrefix + me + "/2026/123/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"ekstensi tak dikenal", domain.ObjectKeyVideoPrefix + me + "/2026/12/" + id.New() + ".exe", me, domain.ErrInvalidObjectKey},
		{"tanpa ekstensi", domain.ObjectKeyVideoPrefix + me + "/2026/12/" + id.New(), me, domain.ErrInvalidObjectKey},
		{"nama bukan short uuid", domain.ObjectKeyVideoPrefix + me + "/2026/12/notauuid.mp4", me, domain.ErrInvalidObjectKey},

		// Path traversal dan pemisah asing -> 400, bukan 403.
		{"traversal titik dua", domain.ObjectKeyVideoPrefix + me + "/2026/12/../../etc/passwd.mp4", me, domain.ErrInvalidObjectKey},
		{"traversal di segmen user", "uploads/video/../2026/12/" + id.New() + ".mp4", me, domain.ErrInvalidObjectKey},
		{"backslash", domain.ObjectKeyVideoPrefix + me + "/2026/12/a\\b.mp4", me, domain.ErrInvalidObjectKey},

		// Milik user lain -> 403, bukan 400: bentuknya sah.
		{"milik user lain", domain.ObjectKeyVideoPrefix + other + "/2026/12/" + id.New() + ".mp4", me, domain.ErrObjectKeyNotOwned},
		{"tanpa identitas", valid, "", domain.ErrObjectKeyNotOwned},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			err := domain.ValidasiObjectKeyVideo(tc.key, tc.userID)
			if tc.wantErr == nil {
				if err != nil {
					t.Fatalf("ValidasiObjectKeyVideo = %v, want nil", err)
				}
				return
			}
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("ValidasiObjectKeyVideo = %v, want %v", err, tc.wantErr)
			}
		})
	}
}

// Ekstensi besar/kecil harus diperlakukan sama: kamera ponsel sering
// menghasilkan .MP4 atau .MOV.
func TestValidasiObjectKeyVideo_EkstensiCaseInsensitive(t *testing.T) {
	const me = "B72whMFEm4JEmDuu3hEmt7"
	for _, ext := range []string{"mp4", "MP4", "Mov", "WEBM", "mkv"} {
		key := domain.ObjectKeyVideoPrefix + me + "/2026/12/" + id.New() + "." + ext
		if err := domain.ValidasiObjectKeyVideo(key, me); err != nil {
			t.Errorf("ext %q: unexpected error %v", ext, err)
		}
	}
}
