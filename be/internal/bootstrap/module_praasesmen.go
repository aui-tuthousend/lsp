package bootstrap

import (
	"github.com/jackc/pgx/v5/pgxpool"
	praasesmenpg "lsp/internal/features/praasesmen/adapters/postgres"
)

type PraAsesmenModule struct {
	Repository *praasesmenpg.Repository
}

func newPraAsesmenModule(pool *pgxpool.Pool) *PraAsesmenModule {
	return &PraAsesmenModule{Repository: praasesmenpg.NewRepository(pool)}
}
