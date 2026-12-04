package http

import "strings"

// HeaderValue mengubah nilai header opsional menjadi pointer; string kosong
// dianggap tidak ada (nil).
func HeaderValue(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

// DerefString mengembalikan nilai dari pointer string, atau "" bila nil.
func DerefString(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

// ClientIP mengambil IP klien dari header X-Forwarded-For (nilai pertama).
func ClientIP(forwardedFor string) *string {
	if forwardedFor == "" {
		return nil
	}
	ip := strings.TrimSpace(strings.Split(forwardedFor, ",")[0])
	if ip == "" {
		return nil
	}
	return &ip
}
