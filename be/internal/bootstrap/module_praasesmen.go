package bootstrap

import (
	"github.com/jackc/pgx/v5/pgxpool"
	praasesmenhttp "lsp/internal/features/praasesmen/adapters/http"
	praasesmenpg "lsp/internal/features/praasesmen/adapters/postgres"
	praasesmenapp "lsp/internal/features/praasesmen/app"
	"lsp/internal/platform/database"
	"lsp/internal/platform/events"
)

type PraAsesmenModule struct {
	Repository *praasesmenpg.Repository
	Service    *praasesmenapp.Service
	Handler    *praasesmenhttp.Handler
}

func newPraAsesmenModule(pool *pgxpool.Pool, tx *database.TxManager, bus events.Bus) *PraAsesmenModule {
	repo := praasesmenpg.NewRepository(pool)
	service := praasesmenapp.NewService(repo, tx, bus)
	handler := praasesmenhttp.NewHandler(service)
	return &PraAsesmenModule{Repository: repo, Service: service, Handler: handler}
}
