package main

import (
	"context"
	"log/slog"
	"os"

	"lsp/internal/platform/database"
	"lsp/seeders"
)

// Runner seeder: mengisi master data & data contoh awal (idempoten).
//
//	Lokal : set -a; . be/.env; set +a; go -C be run ./cmd/seed/main.go
//	Neon  : POSTGRES_DSN='postgres://...neon...' go -C be run ./cmd/seed/main.go
//
// Hanya membutuhkan POSTGRES_DSN.
func main() {
	ctx := context.Background()

	dsn := os.Getenv("POSTGRES_DSN")
	if dsn == "" {
		slog.Error("POSTGRES_DSN wajib diisi (ekspor dari be/.env atau set ke DSN Neon)")
		os.Exit(1)
	}

	pool, err := database.NewPostgresPool(ctx, dsn)
	if err != nil {
		slog.Error("connect postgres", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	summary, err := seeders.Run(ctx, pool)
	if err != nil {
		slog.Error("seed", "error", err)
		os.Exit(1)
	}

	slog.Info("seeding selesai",
		"roles", summary.Roles,
		"users", summary.Users,
		"asesi_profiles", summary.AsesiProfiles,
		"asesor_profiles", summary.AsesorProfiles,
		"document_types", summary.DocumentTypes,
		"assessment_methods", summary.AssessmentMethods,
		"tuk_types", summary.TukTypes,
	)
}
