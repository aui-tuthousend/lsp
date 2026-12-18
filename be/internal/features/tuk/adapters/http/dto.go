package http

import (
	"time"

	"lsp/internal/features/tuk/domain"
	httpplatform "lsp/internal/platform/http"
)

type CreateInput struct {
	Body TUKBody `json:"body"`
}

type UpdateInput struct {
	ID   string       `path:"id"`
	Body TUKPatchBody `json:"body"`
}

type GetInput struct {
	ID string `path:"id"`
}

type DeleteInput struct {
	ID string `path:"id"`
}

type ListInput struct {
	httpplatform.PaginationQuery
}

type TUKBody struct {
	Name       string  `json:"name" minLength:"2" maxLength:"255"`
	Logo       *string `json:"logo,omitempty" doc:"URL/path logo TUK"`
	PostalCode string  `json:"postal_code" minLength:"3" maxLength:"10"`
	Phone      string  `json:"phone" minLength:"5" maxLength:"20"`
	Email      string  `json:"email" format:"email" maxLength:"255"`
	Province   string  `json:"province" minLength:"2" maxLength:"120"`
	City       string  `json:"city" minLength:"2" maxLength:"120"`
	District   string  `json:"district" minLength:"2" maxLength:"120"`
	Village    string  `json:"village" minLength:"2" maxLength:"120"`
	Address    string  `json:"address" minLength:"5"`
	MapsURL    *string `json:"maps_url,omitempty" doc:"Link Google Maps atau provider maps lain (opsional)"`
	Letterhead *string `json:"letterhead,omitempty" doc:"URL/path kop surat TUK"`
}

type TUKPatchBody struct {
	Name       *string `json:"name,omitempty" minLength:"2" maxLength:"255"`
	Logo       *string `json:"logo,omitempty" doc:"URL/path logo TUK"`
	PostalCode *string `json:"postal_code,omitempty" minLength:"3" maxLength:"10"`
	Phone      *string `json:"phone,omitempty" minLength:"5" maxLength:"20"`
	Email      *string `json:"email,omitempty" format:"email" maxLength:"255"`
	Province   *string `json:"province,omitempty" minLength:"2" maxLength:"120"`
	City       *string `json:"city,omitempty" minLength:"2" maxLength:"120"`
	District   *string `json:"district,omitempty" minLength:"2" maxLength:"120"`
	Village    *string `json:"village,omitempty" minLength:"2" maxLength:"120"`
	Address    *string `json:"address,omitempty" minLength:"5"`
	MapsURL    *string `json:"maps_url,omitempty" minLength:"5" doc:"Link Google Maps atau provider maps lain"`
	Letterhead *string `json:"letterhead,omitempty" doc:"URL/path kop surat TUK"`
}

type TUKOutput struct {
	Body TUKDTO `json:"body"`
}

type TUKDTO struct {
	ID         string     `json:"id"`
	Name       string     `json:"name"`
	Logo       *string    `json:"logo,omitempty"`
	PostalCode string     `json:"postal_code"`
	Phone      string     `json:"phone"`
	Email      string     `json:"email"`
	Province   string     `json:"province"`
	City       string     `json:"city"`
	District   string     `json:"district"`
	Village    string     `json:"village"`
	Address    string     `json:"address"`
	MapsURL    *string    `json:"maps_url,omitempty"`
	Letterhead *string    `json:"letterhead,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
	DeletedAt  *time.Time `json:"deleted_at,omitempty"`
}

type DeleteOutput struct{}

func toCreateCommand(body TUKBody) createCommandDTO {
	return createCommandDTO{
		Name:       body.Name,
		Logo:       body.Logo,
		PostalCode: body.PostalCode,
		Phone:      body.Phone,
		Email:      body.Email,
		Province:   body.Province,
		City:       body.City,
		District:   body.District,
		Village:    body.Village,
		Address:    body.Address,
		MapsURL:    body.MapsURL,
		Letterhead: body.Letterhead,
	}
}

type createCommandDTO struct {
	Name       string
	Logo       *string
	PostalCode string
	Phone      string
	Email      string
	Province   string
	City       string
	District   string
	Village    string
	Address    string
	MapsURL    *string
	Letterhead *string
}

func toDTO(tuk domain.TUK) TUKDTO {
	return TUKDTO{
		ID:         tuk.ID,
		Name:       tuk.Name,
		Logo:       tuk.Logo,
		PostalCode: tuk.PostalCode,
		Phone:      tuk.Phone,
		Email:      tuk.Email,
		Province:   tuk.Province,
		City:       tuk.City,
		District:   tuk.District,
		Village:    tuk.Village,
		Address:    tuk.Address,
		MapsURL:    tuk.MapsURL,
		Letterhead: tuk.Letterhead,
		CreatedAt:  tuk.CreatedAt,
		UpdatedAt:  tuk.UpdatedAt,
		DeletedAt:  tuk.DeletedAt,
	}
}

// --- Master jenis TUK ---

type GetTukTypeInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type ListTukTypesInput struct {
	httpplatform.PaginationQuery
	ActiveOnly bool `query:"active_only" default:"true" doc:"Hanya tampilkan jenis TUK aktif"`
}

type CreateTukTypeInput struct {
	Body TukTypeBody `json:"body"`
}

type UpdateTukTypeInput struct {
	ID   string           `path:"id" minLength:"1" maxLength:"32"`
	Body TukTypePatchBody `json:"body"`
}

type DeleteTukTypeInput struct {
	ID string `path:"id" minLength:"1" maxLength:"32"`
}

type TukTypeBody struct {
	Code     string `json:"code" minLength:"1" maxLength:"50" doc:"Kode unik jenis TUK, mis. 'MANDIRI'"`
	Label    string `json:"label" minLength:"1" doc:"Nama tampilan jenis TUK"`
	IsActive *bool  `json:"is_active,omitempty" doc:"Status aktif (default true)"`
}

type TukTypePatchBody struct {
	Code     *string `json:"code,omitempty" minLength:"1" maxLength:"50"`
	Label    *string `json:"label,omitempty" minLength:"1"`
	IsActive *bool   `json:"is_active,omitempty"`
}

type TukTypeOutput struct {
	Body TukTypeDTO `json:"body"`
}

type TukTypeDTO struct {
	ID        string    `json:"id"`
	Code      string    `json:"code"`
	Label     string    `json:"label"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func toTukTypeDTO(tukType domain.TukType) TukTypeDTO {
	return TukTypeDTO{
		ID:        tukType.ID,
		Code:      tukType.Code,
		Label:     tukType.Label,
		IsActive:  tukType.IsActive,
		CreatedAt: tukType.CreatedAt,
		UpdatedAt: tukType.UpdatedAt,
	}
}
