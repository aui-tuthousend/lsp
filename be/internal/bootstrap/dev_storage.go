package bootstrap

import (
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"lsp/internal/platform/storage"
)

// devStorageLimit membatasi ukuran objek yang diterima endpoint dev-storage.
// 512 MB cukup untuk video latihan ~70 detik pada bitrate ponsel.
const devStorageLimit = 512 << 20

// registerDevStorage memasang endpoint PUT/GET objek untuk LocalStorage.
//
// Hanya dipakai saat STORAGE_DRIVER=local (pengembangan). Tanda tangan HMAC
// pada query diperiksa sebelum menyentuh disk, sehingga path tidak bisa
// ditebak dan masa berlakunya terbatas.
func registerDevStorage(mux *http.ServeMux, local *storage.LocalStorage, logger *slog.Logger) {
	mux.HandleFunc("/dev-storage/", func(w http.ResponseWriter, r *http.Request) {
		objectKey := strings.TrimPrefix(r.URL.Path, "/dev-storage/")
		unescaped, err := url.PathUnescape(objectKey)
		if err != nil {
			http.Error(w, "invalid object key", http.StatusBadRequest)
			return
		}
		query := r.URL.Query()
		expRaw := query.Get("exp")
		sig := query.Get("sig")
		if expRaw == "" || sig == "" {
			http.Error(w, "missing signature", http.StatusForbidden)
			return
		}
		exp, err := strconv.ParseInt(expRaw, 10, 64)
		if err != nil {
			http.Error(w, "invalid exp", http.StatusBadRequest)
			return
		}
		if err := local.VerifySignature(unescaped, sig, exp); err != nil {
			http.Error(w, err.Error(), http.StatusForbidden)
			return
		}

		switch r.Method {
		case http.MethodPut:
			body, err := io.ReadAll(io.LimitReader(r.Body, devStorageLimit+1))
			if err != nil {
				http.Error(w, "read body", http.StatusBadRequest)
				return
			}
			if len(body) > devStorageLimit {
				http.Error(w, "object too large", http.StatusRequestEntityTooLarge)
				return
			}
			if err := local.WriteObject(unescaped, body); err != nil {
				logger.Error("dev-storage write", "key", unescaped, "error", err)
				http.Error(w, "write failed", http.StatusInternalServerError)
				return
			}
			logger.Info("dev-storage put", "key", unescaped, "bytes", len(body))
			w.WriteHeader(http.StatusOK)

		case http.MethodGet, http.MethodHead:
			data, err := local.ReadObject(unescaped)
			if err != nil {
				http.Error(w, "not found", http.StatusNotFound)
				return
			}
			// Content-Type ditebak dari ekstensi agar <video> bisa memutar.
			w.Header().Set("Content-Type", mimeForKey(unescaped))
			w.Header().Set("Content-Length", strconv.Itoa(len(data)))
			w.Header().Set("Accept-Ranges", "bytes")
			if r.Method == http.MethodHead {
				w.WriteHeader(http.StatusOK)
				return
			}
			_, _ = w.Write(data)

		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	})
}

func mimeForKey(key string) string {
	lower := strings.ToLower(key)
	switch {
	case strings.HasSuffix(lower, ".mp4"):
		return "video/mp4"
	case strings.HasSuffix(lower, ".mov"):
		return "video/quicktime"
	case strings.HasSuffix(lower, ".webm"):
		return "video/webm"
	case strings.HasSuffix(lower, ".mkv"):
		return "video/x-matroska"
	case strings.HasSuffix(lower, ".csv"):
		return "text/csv"
	case strings.HasSuffix(lower, ".pdf"):
		return "application/pdf"
	case strings.HasSuffix(lower, ".png"):
		return "image/png"
	case strings.HasSuffix(lower, ".jpg"), strings.HasSuffix(lower, ".jpeg"):
		return "image/jpeg"
	}
	return "application/octet-stream"
}
