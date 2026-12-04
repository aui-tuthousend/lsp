package http

import (
	"net/http"
	"testing"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
)

// TestRegisterRoutes memastikan seluruh operasi FR.AK.07 terdaftar tanpa
// konflik route (Huma panic saat registrasi bila ada bentrok).
func TestRegisterRoutes(t *testing.T) {
	mux := http.NewServeMux()
	api := humago.New(mux, huma.DefaultConfig("test", "0.1.0"))
	RegisterRoutes(api, NewHandler(nil))

	if got := len(api.OpenAPI().Paths); got == 0 {
		t.Fatalf("tidak ada route yang terdaftar")
	}
}
