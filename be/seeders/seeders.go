// Package seeders mengisi master data & data contoh awal secara idempoten
// ("create if not exists"), sehingga aman dijalankan berulang kali terhadap
// database mana pun (Postgres lokal maupun Neon) selama skema sudah dimigrasi.
//
// Paket ini hanya butuh DSN Postgres — lihat cmd/seed.
package seeders

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	idgen "lsp/internal/platform/id"
)

// Summary merangkum jumlah baris yang BARU dibuat pada satu kali seeding.
type Summary struct {
	Roles             int
	Users             int
	AsesiProfiles     int
	AsesorProfiles    int
	DocumentTypes     int
	AssessmentMethods int
	TukTypes          int
}

// Run menjalankan seluruh seeder secara berurutan (roles -> users + profil ->
// document types) dan mengembalikan ringkasan.
func Run(ctx context.Context, pool *pgxpool.Pool) (Summary, error) {
	var summary Summary

	roleIDs, created, err := SeedRoles(ctx, pool)
	if err != nil {
		return summary, fmt.Errorf("seed roles: %w", err)
	}
	summary.Roles = created

	users, asesiProfiles, asesorProfiles, err := SeedUsers(ctx, pool, roleIDs)
	if err != nil {
		return summary, fmt.Errorf("seed users: %w", err)
	}
	summary.Users = users
	summary.AsesiProfiles = asesiProfiles
	summary.AsesorProfiles = asesorProfiles

	docTypes, err := SeedDocumentTypes(ctx, pool)
	if err != nil {
		return summary, fmt.Errorf("seed document types: %w", err)
	}
	summary.DocumentTypes = docTypes

	methods, err := SeedAssessmentMethods(ctx, pool)
	if err != nil {
		return summary, fmt.Errorf("seed assessment methods: %w", err)
	}
	summary.AssessmentMethods = methods

	tukTypes, err := SeedTukTypes(ctx, pool)
	if err != nil {
		return summary, fmt.Errorf("seed tuk types: %w", err)
	}
	summary.TukTypes = tukTypes

	return summary, nil
}

// ensureRole mengembalikan id role untuk code terkait; membuat baris baru bila
// belum ada. Return kedua menandai apakah baris baru dibuat.
func ensureRole(ctx context.Context, pool *pgxpool.Pool, s roleSeed) (string, bool, error) {
	var id string
	err := pool.QueryRow(ctx, `SELECT id FROM roles WHERE code = $1`, string(s.Code)).Scan(&id)
	if err == nil {
		return id, false, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", false, err
	}

	id = idgen.New()
	if _, err := pool.Exec(ctx,
		`INSERT INTO roles (id, code, name, description) VALUES ($1, $2, $3, $4)`,
		id, string(s.Code), s.Name, s.Description); err != nil {
		return "", false, err
	}
	return id, true, nil
}

// ensureUser mengembalikan id user untuk email terkait; membuat baris baru
// (dengan password ter-hash) bila belum ada.
func ensureUser(ctx context.Context, pool *pgxpool.Pool, roleID string, s userSeed) (string, bool, error) {
	var id string
	err := pool.QueryRow(ctx, `SELECT id FROM users WHERE email = $1`, s.Email).Scan(&id)
	if err == nil {
		return id, false, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", false, err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(s.Password), bcrypt.DefaultCost)
	if err != nil {
		return "", false, err
	}

	id = idgen.New()
	if _, err := pool.Exec(ctx,
		`INSERT INTO users (id, role_id, isvalid, name, email, phone, nomor_registrasi, password_hash)
		 VALUES ($1, $2, true, $3, $4, $5, $6, $7)`,
		id, roleID, s.Name, s.Email, s.Phone, s.NomorRegistrasi, string(hash)); err != nil {
		return "", false, err
	}
	return id, true, nil
}

// ensureAsesiProfile membuat asesi_profiles (field wajib saja) bila belum ada.
func ensureAsesiProfile(ctx context.Context, pool *pgxpool.Pool, userID string, p asesiProfileSeed) (bool, error) {
	tag, err := pool.Exec(ctx, `
		INSERT INTO asesi_profiles (
			id, user_id, full_name, nik, phone, is_male, birth_place, birth_date,
			occupation, education_level, ktp_address, domicile_same_as_ktp,
			province, city, district, village
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12, $13, $14, $15)
		ON CONFLICT DO NOTHING`,
		idgen.New(), userID, p.FullName, p.NIK, p.Phone, p.IsMale, p.BirthPlace, p.BirthDate,
		p.Occupation, p.EducationLevel, p.KtpAddress, p.Province, p.City, p.District, p.Village)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// ensureAsesorProfile membuat asesor_profiles (field wajib saja: user_id) bila
// belum ada. Kolom lain memakai default/NULL.
func ensureAsesorProfile(ctx context.Context, pool *pgxpool.Pool, userID string) (bool, error) {
	tag, err := pool.Exec(ctx, `INSERT INTO asesor_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, userID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// ensureDocumentType membuat document_types bila code belum ada.
func ensureDocumentType(ctx context.Context, pool *pgxpool.Pool, s documentTypeSeed) (bool, error) {
	tag, err := pool.Exec(ctx,
		`INSERT INTO document_types (id, code, label) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
		idgen.New(), s.Code, s.Label)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}
