package auth

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/danielgtaylor/huma/v2"
)

func NewJWTAuthMiddleware(provider *JWTProvider) func(huma.Context, func(huma.Context)) {
	return func(ctx huma.Context, next func(huma.Context)) {
		if isPublic(ctx.Operation()) {
			// Operasi publik tetap boleh membawa token: endpoint seperti
			// presign butuh identitas bila tujuannya berkas milik user
			// (video), tapi juga harus tetap bisa dipanggil tanpa sesi
			// untuk dokumen pendaftaran. Klaim dipasang bila token sah.
			if token := bearerToken(ctx); token != "" {
				if claims, err := provider.VerifyToken(token); err == nil {
					next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
					return
				}
			}
			next(ctx)
			return
		}
		token := bearerToken(ctx)
		if token == "" {
			writeUnauthorized(ctx, "missing bearer token")
			return
		}
		claims, err := provider.VerifyToken(token)
		if err != nil {
			writeUnauthorized(ctx, "invalid bearer token")
			return
		}
		next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
	}
}

// bearerToken mengambil token dari header Authorization, atau dari query
// `?token=` sebagai fallback untuk koneksi streaming (SSE) yang tidak bisa
// mengirim header custom dari EventSource browser.
func bearerToken(ctx huma.Context) string {
	if header := ctx.Header("Authorization"); strings.HasPrefix(header, "Bearer ") {
		return strings.TrimPrefix(header, "Bearer ")
	}
	return ctx.Query("token")
}

// devProvider dipakai middleware dev untuk memverifikasi JWT bila klien
// mengirimkannya; diisi lewat SetDevJWTProvider saat bootstrap.
var devProvider *JWTProvider

// SetDevJWTProvider memasang provider JWT untuk mode DISABLE_AUTH.
func SetDevJWTProvider(p *JWTProvider) { devProvider = p }

func NewDevAuthMiddleware() func(huma.Context, func(huma.Context)) {
	return func(ctx huma.Context, next func(huma.Context)) {
		if isPublic(ctx.Operation()) {
			// Operasi publik tetap boleh membawa identitas: presign
			// purpose=video butuh pemilik berkas. JWT asli diutamakan,
			// lalu header dev, dan keduanya boleh absen (dokumen
			// pendaftaran tetap jalan tanpa sesi).
			if devProvider != nil {
				if token := bearerToken(ctx); token != "" {
					if claims, err := devProvider.VerifyToken(token); err == nil {
						next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
						return
					}
				}
			}
			if userID := ctx.Header("X-Dev-User-ID"); userID != "" {
				claims := UserClaims{
					UserID: userID,
					Email:  firstNonEmpty(ctx.Header("X-Dev-Email"), "dev@example.test"),
					Role:   firstNonEmpty(ctx.Header("X-Dev-Role"), "asesi"),
					Name:   firstNonEmpty(ctx.Header("X-Dev-Name"), "Dev User"),
				}
				next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
				return
			}
			next(ctx)
			return
		}

		// Token JWT asli diutamakan bila ada: DISABLE_AUTH dipakai supaya
		// developer tidak perlu menyiapkan user, bukan untuk membuang peran
		// yang sudah dikirim klien. Tanpa ini, semua request dev jatuh ke
		// peran default "admin" dan route yang hanya untuk asesi/asesor
		// menjawab 403 — perilaku yang tidak mungkin terjadi di produksi.
		if devProvider != nil {
			if token := bearerToken(ctx); token != "" {
				if claims, err := devProvider.VerifyToken(token); err == nil {
					next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
					return
				}
			}
		}
		userID := ctx.Header("X-Dev-User-ID")
		if userID == "" {
			userID = "dev-user"
		}
		role := ctx.Header("X-Dev-Role")
		if role == "" {
			role = "admin"
		}
		email := ctx.Header("X-Dev-Email")
		if email == "" {
			email = "dev@example.test"
		}
		name := ctx.Header("X-Dev-Name")
		if name == "" {
			name = "Dev User"
		}
		claims := UserClaims{UserID: userID, Email: email, Role: role, Name: name}
		next(huma.WithContext(ctx, ContextWithClaims(ctx.Context(), claims)))
	}
}

func isPublic(op *huma.Operation) bool {
	if op == nil {
		return false
	}
	return op.Metadata != nil && op.Metadata["public"] == true
}

func PublicOperation(o *huma.Operation) {
	if o.Metadata == nil {
		o.Metadata = map[string]any{}
	}
	o.Metadata["public"] = true
}

func firstNonEmpty(v, fallback string) string {
	if v != "" {
		return v
	}
	return fallback
}

func writeUnauthorized(ctx huma.Context, message string) {
	ctx.SetStatus(401)
	ctx.SetHeader("Content-Type", "application/json")
	_ = json.NewEncoder(ctx.BodyWriter()).Encode(map[string]string{"error": message})
}

func writeForbidden(ctx huma.Context, message string) {
	ctx.SetStatus(403)
	ctx.SetHeader("Content-Type", "application/json")
	_ = json.NewEncoder(ctx.BodyWriter()).Encode(map[string]string{"error": message})
}

// RequireRoles membatasi sebuah operasi Huma hanya untuk role tertentu.
// Dipakai bersama middleware autentikasi global yang sudah menaruh claims di
// context (lihat NewJWTAuthMiddleware / NewDevAuthMiddleware).
func RequireRoles(roles ...string) func(*huma.Operation) {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}
	return func(o *huma.Operation) {
		o.Middlewares = append(o.Middlewares, func(ctx huma.Context, next func(huma.Context)) {
			claims, ok := ClaimsFromContext(ctx.Context())
			if !ok {
				writeUnauthorized(ctx, "unauthenticated")
				return
			}
			if _, ok := allowed[claims.Role]; !ok {
				writeForbidden(ctx, "forbidden")
				return
			}
			next(ctx)
		})
	}
}

// RequireOwnerOrRoles mengizinkan operasi bila user memiliki salah satu role,
// atau bila user adalah pemilik resource yang ditunjuk path param `param`.
// `ownerOf` memetakan nilai path param tersebut menjadi id user pemilik.
func RequireOwnerOrRoles(param string, ownerOf func(ctx context.Context, id string) (string, bool), roles ...string) func(*huma.Operation) {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}
	return func(o *huma.Operation) {
		o.Middlewares = append(o.Middlewares, func(ctx huma.Context, next func(huma.Context)) {
			claims, ok := ClaimsFromContext(ctx.Context())
			if !ok {
				writeUnauthorized(ctx, "unauthenticated")
				return
			}
			if _, ok := allowed[claims.Role]; ok {
				next(ctx)
				return
			}
			if ownerID, found := ownerOf(ctx.Context(), ctx.Param(param)); found && ownerID == claims.UserID {
				next(ctx)
				return
			}
			writeForbidden(ctx, "forbidden")
		})
	}
}

// RequireOwnerOrRolesAny mengizinkan operasi bila user memiliki salah satu
// role, atau bila id user-nya termasuk pemilik resource pada path param
// `param`. Berbeda dari RequireOwnerOrRoles yang hanya mengenal satu pemilik
// (asesi), varian ini menerima beberapa pemilik sekaligus — dipakai modul
// asesmen yang punya dua pihak berhak: asesi pemilik permohonan DAN asesor
// yang di-plotting.
//
// Role yang diizinkan harus berisi staff saja; jangan masukkan role asesor di
// sini, sebab itu membuka seluruh permohonan untuk semua asesor.
func RequireOwnerOrRolesAny(param string, ownersOf func(ctx context.Context, id string) ([]string, bool), roles ...string) func(*huma.Operation) {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}
	return func(o *huma.Operation) {
		o.Middlewares = append(o.Middlewares, func(ctx huma.Context, next func(huma.Context)) {
			claims, ok := ClaimsFromContext(ctx.Context())
			if !ok {
				writeUnauthorized(ctx, "unauthenticated")
				return
			}
			if _, ok := allowed[claims.Role]; ok {
				next(ctx)
				return
			}
			owners, found := ownersOf(ctx.Context(), ctx.Param(param))
			if found {
				for _, ownerID := range owners {
					if ownerID != "" && ownerID == claims.UserID {
						next(ctx)
						return
					}
				}
			}
			writeForbidden(ctx, "forbidden")
		})
	}
}

// RequireSelfOrRoles mengizinkan operasi bila user memiliki salah satu role,
// atau bila id pada path param `param` sama dengan id user yang terautentikasi.
func RequireSelfOrRoles(param string, roles ...string) func(*huma.Operation) {
	return RequireOwnerOrRoles(param, func(_ context.Context, id string) (string, bool) {
		return id, true
	}, roles...)
}
