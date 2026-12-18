package app

import (
	"context"

	"lsp/internal/features/praasesmen/domain"
)

// planMethodMaps memuat master metode asesmen: lookup by id + instrumen default
// (instrumen pertama) tiap metode.
func (s *Service) planMethodMaps(ctx context.Context) (map[string]domain.AssessmentMethod, map[string]*string, error) {
	methods, err := s.allMethods(ctx)
	if err != nil {
		return nil, nil, err
	}
	byID := make(map[string]domain.AssessmentMethod, len(methods))
	firstInstrument := make(map[string]*string, len(methods))
	for _, m := range methods {
		byID[m.ID] = m
		if len(m.InstrumentIDs) > 0 {
			instrumentID := m.InstrumentIDs[0]
			firstInstrument[m.ID] = &instrumentID
		}
	}
	return byID, firstInstrument, nil
}

// generatePlanUnits membuat baris default FR.MAPA.01 dari pemetaan admin: untuk
// setiap unit skema, metode(U) = metode yang dipetakan admin pada kombinasi
// (potensi asesi terpilih, jenis TUK permohonan). Metode terkunci (asesor tidak
// mengubahnya); instrumen default = instrumen pertama metode tsb. Bila unit tidak
// punya pemetaan, tidak ada baris yang dibuat.
func (s *Service) generatePlanUnits(ctx context.Context, applicationID, schemaID, potentialID, tukTypeID string, schemaUnits []domain.PlanSchemaUnit) ([]domain.AssessmentPlanUnit, error) {
	allowed, err := s.allowedUnitMethods(ctx, schemaID, potentialID, tukTypeID)
	if err != nil {
		return nil, err
	}
	methodByID, firstInstrument, err := s.planMethodMaps(ctx)
	if err != nil {
		return nil, err
	}

	units := make([]domain.AssessmentPlanUnit, 0)
	for _, u := range schemaUnits {
		for _, methodID := range allowed[u.ID] {
			method := methodByID[methodID]
			units = append(units, domain.AssessmentPlanUnit{
				CompetencyUnitID:   u.ID,
				UnitCode:           u.Code,
				UnitTitle:          u.Title,
				AssessmentMethodID: methodID,
				MethodCode:         method.Code,
				MethodName:         method.Name,
				InstrumentID:       firstInstrument[methodID],
			})
		}
	}
	return units, nil
}

// allowedUnitMethods mengelompokkan pemetaan unit->metode sebuah skema per unit
// pada kombinasi (potensi asesi, jenis TUK) tertentu.
func (s *Service) allowedUnitMethods(ctx context.Context, schemaID, potentialID, tukTypeID string) (map[string][]string, error) {
	mappings, err := s.repo.ListUnitMethods(ctx, schemaID, potentialID, tukTypeID)
	if err != nil {
		return nil, err
	}
	byUnit := make(map[string][]string, len(mappings))
	for _, m := range mappings {
		byUnit[m.CompetencyUnitID] = append(byUnit[m.CompetencyUnitID], m.AssessmentMethodID)
	}
	return byUnit, nil
}
