package storage

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// LocalStorage adalah implementasi ObjectStorage untuk pengembangan: objek
// ditulis ke direktori lokal, bukan ke cloud. Dipakai agar alur presigned
// upload → worker → analyzer bisa diuji penuh tanpa kredensial R2.
//
// URL yang dikembalikan menunjuk ke endpoint API sendiri
// (`/dev-storage/<key>?exp=…&sig=…`), bukan domain R2. Tanda tangannya HMAC
// atas key+kedaluwarsa, sehingga path tidak bisa dipakai sembarangan walau
// server dev terbuka.
//
// JANGAN dipakai di produksi: tidak ada redundansi, tidak ada ACL, dan file
// disimpan dalam bentuk apa adanya di disk server.
type LocalStorage struct {
	dir     string
	baseURL string // mis. http://127.0.0.1:8090
	secret  []byte
}

func NewLocalStorage(dir, baseURL string, secret []byte) (*LocalStorage, error) {
	if dir == "" {
		return nil, errors.New("local storage dir is required")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create storage dir: %w", err)
	}
	return &LocalStorage{dir: dir, baseURL: strings.TrimRight(baseURL, "/"), secret: secret}, nil
}

// resolve memetakan object key ke path disk, menolak traversal.
func (s *LocalStorage) resolve(objectKey string) (string, error) {
	if objectKey == "" {
		return "", errors.New("empty object key")
	}
	clean := filepath.Clean("/" + objectKey)
	if strings.Contains(objectKey, "..") || clean == "/" {
		return "", errors.New("invalid object key")
	}
	full := filepath.Join(s.dir, filepath.FromSlash(clean))
	// Pastikan hasil akhir tetap di dalam dir.
	rel, err := filepath.Rel(s.dir, full)
	if err != nil || strings.HasPrefix(rel, "..") {
		return "", errors.New("object key escapes storage dir")
	}
	return full, nil
}

func (s *LocalStorage) sign(objectKey string, exp int64) string {
	mac := hmac.New(sha256.New, s.secret)
	fmt.Fprintf(mac, "%s|%d", objectKey, exp)
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (s *LocalStorage) urlFor(objectKey string, expires time.Duration) string {
	exp := time.Now().Add(expires).Unix()
	q := url.Values{}
	q.Set("exp", fmt.Sprint(exp))
	q.Set("sig", s.sign(objectKey, exp))
	return fmt.Sprintf("%s/dev-storage/%s?%s", s.baseURL, objectKey, q.Encode())
}

func (s *LocalStorage) PresignedPutURL(ctx context.Context, objectKey, contentType string, expires time.Duration) (string, error) {
	// Klien akan PUT langsung ke endpoint dev-storage; handler memverifikasi sig.
	return s.urlFor(objectKey, expires), nil
}

func (s *LocalStorage) PresignedGetURL(ctx context.Context, objectKey string, expires time.Duration) (string, error) {
	return s.urlFor(objectKey, expires), nil
}

func (s *LocalStorage) PublicURL(objectKey string) string {
	return s.baseURL + "/dev-storage/" + objectKey
}

func (s *LocalStorage) Delete(ctx context.Context, objectKey string) error {
	full, err := s.resolve(objectKey)
	if err != nil {
		return err
	}
	if err := os.Remove(full); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func (s *LocalStorage) Exists(ctx context.Context, objectKey string) (bool, error) {
	full, err := s.resolve(objectKey)
	if err != nil {
		return false, err
	}
	_, statErr := os.Stat(full)
	if statErr == nil {
		return true, nil
	}
	if os.IsNotExist(statErr) {
		return false, nil
	}
	return false, statErr
}

// --- Dipakai handler dev-storage ---

// VerifySignature memeriksa tanda tangan URL dan masa berlakunya.
func (s *LocalStorage) VerifySignature(objectKey, sig string, exp int64) error {
	if time.Now().Unix() > exp {
		return errors.New("presigned url expired")
	}
	if !hmac.Equal([]byte(sig), []byte(s.sign(objectKey, exp))) {
		return errors.New("invalid signature")
	}
	return nil
}

// WriteObject menulis isi objek (dipakai handler PUT).
func (s *LocalStorage) WriteObject(objectKey string, data []byte) error {
	full, err := s.resolve(objectKey)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return err
	}
	return os.WriteFile(full, data, 0o644)
}

// ReadObject membaca isi objek (dipakai handler GET dan worker).
func (s *LocalStorage) ReadObject(objectKey string) ([]byte, error) {
	full, err := s.resolve(objectKey)
	if err != nil {
		return nil, err
	}
	return os.ReadFile(full)
}

// Dir mengembalikan direktori akar (untuk log/diagnostik).
func (s *LocalStorage) Dir() string { return s.dir }
