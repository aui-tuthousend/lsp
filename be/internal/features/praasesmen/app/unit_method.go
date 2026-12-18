package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
)

// --- Pemetaan default unit kompetensi -> metode asesmen (Admin LSP) ---

// UnitMethodDetail mengambil pemetaan unit->metode sebuah skema pada kombinasi
// (potensi asesi, jenis TUK) tertentu: daftar unit skema beserta metode yang
// terpetakan + master metode aktif (untuk dipilih).
func (s *Service) UnitMethodDetail(ctx context.Context, schemaID, potentialID, tukTypeID string) (domain.UnitMethodDetail, error) {
	schemaUnits, err := s.repo.ListSchemaUnits(ctx, schemaID)
	if err != nil {
		return domain.UnitMethodDetail{}, err
	}
	byUnit, err := s.allowedUnitMethods(ctx, schemaID, potentialID, tukTypeID)
	if err != nil {
		return domain.UnitMethodDetail{}, err
	}
	methods, err := s.activeMethods(ctx)
	if err != nil {
		return domain.UnitMethodDetail{}, err
	}

	units := make([]domain.UnitMethodItem, 0, len(schemaUnits))
	for _, u := range schemaUnits {
		ids := byUnit[u.ID]
		if ids == nil {
			ids = []string{}
		}
		units = append(units, domain.UnitMethodItem{
			CompetencyUnitID: u.ID,
			Code:             u.Code,
			Title:            u.Title,
			MethodIDs:        ids,
		})
	}
	return domain.UnitMethodDetail{
		SchemaID:         schemaID,
		PotentialID:      potentialID,
		TukTypeID:        tukTypeID,
		Units:            units,
		AvailableMethods: methods,
	}, nil
}

// SaveUnitMethods menggantikan pemetaan unit->metode sebuah skema pada kombinasi
// (potensi asesi, jenis TUK) tertentu (set-semantik).
func (s *Service) SaveUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string, cmd SaveUnitMethodsCommand) (domain.UnitMethodDetail, error) {
	mappings := make([]domain.CompetencyUnitMethod, 0)
	for _, u := range cmd.Units {
		for i, methodID := range u.MethodIDs {
			mappings = append(mappings, domain.CompetencyUnitMethod{
				CompetencyUnitID:   u.CompetencyUnitID,
				AssessmentMethodID: methodID,
				SortOrder:          i,
			})
		}
	}
	if err := s.repo.ReplaceUnitMethods(ctx, schemaID, potentialID, tukTypeID, mappings); err != nil {
		return domain.UnitMethodDetail{}, err
	}
	return s.UnitMethodDetail(ctx, schemaID, potentialID, tukTypeID)
}

// --- Command types ---

type UnitMethodItemCommand struct {
	CompetencyUnitID string
	MethodIDs        []string
}

type SaveUnitMethodsCommand struct {
	Units []UnitMethodItemCommand
}
