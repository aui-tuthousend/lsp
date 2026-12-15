package bootstrap

import (
	"github.com/jackc/pgx/v5/pgxpool"
	alumadaadapter "lsp/internal/features/asesmenjarakjauh/adapters/alumada"
	raahttp "lsp/internal/features/asesmenjarakjauh/adapters/http"
	raapg "lsp/internal/features/asesmenjarakjauh/adapters/postgres"
	raaapp "lsp/internal/features/asesmenjarakjauh/app"
	raadomain "lsp/internal/features/asesmenjarakjauh/domain"
	"lsp/internal/platform/config"
	"lsp/internal/platform/database"
	"lsp/internal/platform/storage"
)

// AsesmenJarakJauhModule adalah bounded context asesmen jarak jauh (observasi
// demonstrasi terkomputerisasi). Analyzer adalah adapter outbound ke server
// Alumada; LSP tidak menyimpan kode ML.
type AsesmenJarakJauhModule struct {
	Repository *raapg.Repository
	Analyzer   raadomain.MovementAnalyzer
	Service    *raaapp.Service
	Handler    *raahttp.Handler
}

func newAsesmenJarakJauhModule(pool *pgxpool.Pool, cfg config.Config, tx *database.TxManager, objStorage storage.ObjectStorage) *AsesmenJarakJauhModule {
	repo := raapg.NewRepository(pool)
	analyzer := alumadaadapter.NewClient(cfg.AlumadaBaseURL, cfg.AlumadaToken)
	service := raaapp.NewService(repo, analyzer, tx)
	handler := raahttp.NewHandler(service, objStorage)
	return &AsesmenJarakJauhModule{Repository: repo, Analyzer: analyzer, Service: service, Handler: handler}
}
