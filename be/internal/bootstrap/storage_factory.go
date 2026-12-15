package bootstrap

import (
	"context"
	"fmt"
	"os"
	"strings"

	"lsp/internal/platform/config"
	"lsp/internal/platform/storage"
)

// NewObjectStorage memilih implementasi ObjectStorage berdasarkan konfigurasi.
//
// Urutan: STORAGE_DRIVER=local → LocalStorage (dev, disk); selain itu R2 bila
// R2_* terisi; jika keduanya kosong, kembalikan nil (job asesmen jarak jauh
// akan menandai dirinya FAILED dengan pesan yang jelas, bukan panic).
//
// Dipakai bersama oleh cmd/api dan cmd/worker supaya keduanya melihat objek
// yang sama — presigned URL yang dibuat API harus bisa dibaca worker.
func NewObjectStorage(ctx context.Context, cfg config.Config) (storage.ObjectStorage, error) {
	switch {
	case cfg.StorageDriver == "local":
		secret := []byte(cfg.JWTSecret)
		if len(secret) == 0 {
			secret = []byte("lsp-dev-local-storage")
		}
		dir := cfg.LocalStorageDir
		if dir == "" {
			dir = os.TempDir() + "/lsp-storage"
		}
		return storage.NewLocalStorage(dir, localStorageBaseURL(cfg), secret)

	case cfg.HasR2Config():
		return storage.NewS3Storage(ctx, cfg)

	default:
		return nil, nil
	}
}

// localStorageBaseURL membangun URL dasar untuk presigned URL LocalStorage.
// Klien (browser/worker) mengakses alamat yang sama dengan server.
func localStorageBaseURL(cfg config.Config) string {
	if v := os.Getenv("LOCAL_STORAGE_BASE_URL"); v != "" {
		return strings.TrimRight(v, "/")
	}
	addr := cfg.HTTPAddr
	if addr == "" {
		addr = "127.0.0.1:8080"
	} else if strings.HasPrefix(addr, ":") {
		addr = "127.0.0.1" + addr
	} else if strings.HasPrefix(addr, "0.0.0.0:") {
		addr = "127.0.0.1:" + strings.TrimPrefix(addr, "0.0.0.0:")
	}
	return "http://" + addr
}

var _ = fmt.Sprintf
