package bootstrap

import (
	stdhttp "net/http"
	"testing"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	apl02http "lsp/internal/features/apl02/adapters/http"
	praasesmenhttp "lsp/internal/features/praasesmen/adapters/http"
)

// TestSchemaNamerNoDuplicate memastikan dua modul yang mendefinisikan tipe
// bernama sama (mis. ApplicationInfoDTO di apl02 & praasesmen) tidak memicu
// panic Huma "duplicate name" saat registrasi route, berkat schemaNamer
// yang memberi prefix nama fitur.
func TestSchemaNamerNoDuplicate(t *testing.T) {
	mux := stdhttp.NewServeMux()
	cfg := huma.DefaultConfig("test", "0.1.0")
	cfg.Components.Schemas = huma.NewMapRegistry("#/components/schemas/", schemaNamer)
	api := humago.New(mux, cfg)

	apl02http.RegisterRoutes(api, apl02http.NewHandler(nil, nil))
	praasesmenhttp.RegisterRoutes(api, praasesmenhttp.NewHandler(nil))

	if got := len(api.OpenAPI().Paths); got == 0 {
		t.Fatalf("tidak ada route yang terdaftar")
	}
}
