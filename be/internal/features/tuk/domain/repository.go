package domain

import "context"

type ListParams struct {
	Limit  int
	Offset int
}

type ListResult struct {
	Items []TUK
	Total int
}

type Repository interface {
	Create(ctx context.Context, tuk TUK) error
	Patch(ctx context.Context, patch Patch) (TUK, error)
	FindByID(ctx context.Context, id string) (TUK, error)
	List(ctx context.Context, params ListParams) (ListResult, error)
	Delete(ctx context.Context, id string) error

	CreateTukType(ctx context.Context, tukType TukType) error
	PatchTukType(ctx context.Context, patch TukTypePatch) (TukType, error)
	FindTukTypeByID(ctx context.Context, id string) (TukType, error)
	ListTukTypes(ctx context.Context, params TukTypeListParams) (TukTypeListResult, error)
	DeleteTukType(ctx context.Context, id string) error
}
