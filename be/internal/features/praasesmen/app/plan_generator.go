package app

import (
	"context"
	"errors"

	"lsp/internal/features/praasesmen/domain"
)

// generatePlanUnits membuat baris default FR.MAPA.01 dari rumus:
//
//	metode(U) = (metode dari potensi asesi terpilih ∪ bukti FR.AK.01) ∩ allowed(U)
//
// dengan allowed(U) adalah metode yang terdaftar untuk unit U pada pemetaan admin
// (competency_unit_assessment_methods). Bila irisan kosong, dipakai seluruh
// allowed(U); bila unit tidak punya pemetaan, tidak ada baris (diisi asesor).
// Instrumen default diambil dari instrumen pertama metode terkait (bila ada).
func (s *Service) generatePlanUnits(ctx context.Context, applicationID, schemaID string, schemaUnits []domain.PlanSchemaUnit) ([]domain.AssessmentPlanUnit, error) {
	selected, err := s.selectedMethodIDs(ctx, applicationID)
	if err != nil {
		return nil, err
	}
	allowed, err := s.allowedUnitMethods(ctx, schemaID)
	if err != nil {
		return nil, err
	}
	methods, err := s.allMethods(ctx)
	if err != nil {
		return nil, err
	}
	firstInstrument := make(map[string]*string, len(methods))
	methodByID := make(map[string]domain.AssessmentMethod, len(methods))
	for _, m := range methods {
		methodByID[m.ID] = m
		if len(m.InstrumentIDs) > 0 {
			instrumentID := m.InstrumentIDs[0]
			firstInstrument[m.ID] = &instrumentID
		}
	}

	units := make([]domain.AssessmentPlanUnit, 0)
	for _, u := range schemaUnits {
		unitMethods := intersectMethods(selected, allowed[u.ID])
		if len(unitMethods) == 0 {
			unitMethods = allowed[u.ID]
		}
		for _, methodID := range unitMethods {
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

// selectedMethodIDs mengumpulkan ID metode asesmen dari potensi asesi terpilih
// (FR.AK.07) dan bukti yang disetujui (FR.AK.01) untuk sebuah permohonan.
func (s *Service) selectedMethodIDs(ctx context.Context, applicationID string) (map[string]bool, error) {
	selected := map[string]bool{}

	potentialIDs, err := s.repo.ListApplicationPotentialIDs(ctx, applicationID)
	if err != nil {
		return nil, err
	}
	if len(potentialIDs) > 0 {
		potentials, err := s.allPotentials(ctx)
		if err != nil {
			return nil, err
		}
		chosen := make(map[string]bool, len(potentialIDs))
		for _, id := range potentialIDs {
			chosen[id] = true
		}
		for _, p := range potentials {
			if !chosen[p.ID] {
				continue
			}
			for _, methodID := range p.MethodIDs {
				selected[methodID] = true
			}
		}
	}

	agreement, err := s.repo.FindAgreementByApplicationID(ctx, applicationID)
	switch {
	case err == nil:
		for _, methodID := range agreement.MethodIDs {
			selected[methodID] = true
		}
	case errors.Is(err, domain.ErrNotFound):
	default:
		return nil, err
	}
	return selected, nil
}

// allowedUnitMethods mengelompokkan pemetaan unit->metode sebuah skema per unit.
func (s *Service) allowedUnitMethods(ctx context.Context, schemaID string) (map[string][]string, error) {
	mappings, err := s.repo.ListUnitMethods(ctx, schemaID)
	if err != nil {
		return nil, err
	}
	byUnit := make(map[string][]string, len(mappings))
	for _, m := range mappings {
		byUnit[m.CompetencyUnitID] = append(byUnit[m.CompetencyUnitID], m.AssessmentMethodID)
	}
	return byUnit, nil
}

// intersectMethods mengembalikan metode pada allowed yang juga ada di selected,
// dengan menjaga urutan allowed.
func intersectMethods(selected map[string]bool, allowed []string) []string {
	out := make([]string, 0, len(allowed))
	for _, methodID := range allowed {
		if selected[methodID] {
			out = append(out, methodID)
		}
	}
	return out
}
