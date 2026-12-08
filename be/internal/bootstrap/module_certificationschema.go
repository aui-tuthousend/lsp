package bootstrap

import (
	"github.com/jackc/pgx/v5/pgxpool"
	schemahttp "lsp/internal/features/certificationschema/adapters/http"
	schemapg "lsp/internal/features/certificationschema/adapters/postgres"
	"lsp/internal/features/certificationschema/app"
	"lsp/internal/platform/cache"
)

type CertificationschemaModule struct {
	Repository *schemapg.Repository
	Service    *app.Service
	Handler    *schemahttp.Handler
}

func newCertificationschemaModule(pool *pgxpool.Pool, cache *cache.Cache) *CertificationschemaModule {
	repo := schemapg.NewRepository(pool)
	service := app.NewService(repo, cache)
	handler := schemahttp.NewHandler(service)
	return &CertificationschemaModule{Repository: repo, Service: service, Handler: handler}
}
