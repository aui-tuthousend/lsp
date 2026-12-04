package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
)

// --- FR.AK.01: Pra-Asesmen & Persetujuan Asesmen ---

// ListPreAssessments mendaftar pra-asesmen (FR.AK.01) sesuai filter peran.
func (s *Service) ListPreAssessments(ctx context.Context, params domain.PreAssessmentListParams) (domain.PreAssessmentListResult, error) {
	return s.repo.ListPreAssessments(ctx, params)
}
