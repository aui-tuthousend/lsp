# T13 — Otorisasi berkas asesmen: hanya job yang ditugaskan

Status: **selesai, terverifikasi terhadap API berjalan** (bukan hanya unit test).
Keputusan yang dipakai: opsi (c) — asesor hanya boleh mengakses job yang
ditugaskan kepadanya, dasarnya relasi `asesor_assignments`.

## Aturan yang ditegakkan

1. Asesor hanya membaca job yang terkait penugasan aktif miliknya
   (`asesor_assignments.status IN ('PENDING','ACCEPTED')`).
2. Asesor hanya menilai (`ScoreMovement`) dan memverifikasi batas
   (`VerifyBoundary`) pada job yang ditugaskan kepadanya.
3. Asesor tanpa penugasan atas job itu mendapat **403** (bukan 404), sesuai
   keputusan.
4. Menukar `job_id` di URL tidak membuka data asesi lain — baik untuk asesi
   (hanya job miliknya) maupun asesor (hanya penugasannya).

Peran staff (`admin`, `admin_lsp`, `manager_sertifikasi`, `validator`) tetap
melihat semua job; itu kebutuhan pengawasan, bukan celah.

## Cakupan yang diubah (T13)

| Endpoint | Sebelumnya | Sesudah |
|---|---|---|
| `GET /asesmen-jarak-jauh/jobs` | asesi difilter, asesor TIDAK difilter | filter lewat `JobScope` di SQL |
| `GET /asesmen-jarak-jauh/jobs/{job_id}` | role-only | `GetJobScoped` → 403 |
| `GET .../jobs/{job_id}/movements` | role-only | `GetJobScoped` → 403 |
| `GET .../jobs/{job_id}/summary` | role-only | `GetJobScoped` → 403 |
| `GET .../jobs/{job_id}/video-url` | role-only | `GetJobScoped` → 403 (sebelum URL terbit) |
| `PUT .../movements/{idx}/verify` | role-only | `GetJobScoped` → 403 |
| `PUT .../movements/{idx}/score` | role-only | `GetJobScoped` → 403 |
| `GET /asesmen-jarak-jauh/participants` | semua peserta ke semua peran | agregasi difilter scope di CTE |
| `GET /asesmen-jarak-jauh/participants/{user_id}` | role-only | hanya job dalam penugasan; selain itu 404 |
| pra-asesmen `readAccess` / `writeAccess` | role `asesor` didaftarkan → semua asesor lolos | asesor lolos hanya bila `asesor_id` permohonan |
| APL-01 `GET /apl01/{id}` | sama | asesor lolos hanya bila di-plotting |
| APL-02 `readAccess` / `readAccessByApplication` | sama | asesor lolos hanya bila di-plotting |

Endpoint pra-asesmen/APL-01/APL-02 **tidak** diperluas: hanya guard kepemilikan
yang diperketat, karena berkas itu bagian dari alur asesmen.

## Bagian kode

- `be/internal/features/asesmenjarakjauh/domain/domain.go`
  `JobScope`, `TanpaBatas()`, `ScopeAsesi()`, `ScopeAsesor()`,
  `BolehAksesJob()`, `ErrJobForbidden`, `Job.AsesorID`.
- `be/internal/features/asesmenjarakjauh/app/service.go`
  `GetJobScoped`, `ListMovements(...,scope)`, `VerifyBoundary(...,scope)`,
  `ScoreMovementCommand.Scope`, `GetJobScoreSummary(...,scope)`,
  `GetParticipantGrouped(...,scope)`.
- `be/internal/features/asesmenjarakjauh/adapters/http/handler.go`
  `scopeFor(claims)` — satu-satunya pemetaan peran → wewenang.
- `be/internal/features/asesmenjarakjauh/adapters/postgres/repository.go`
  `jobReadColumns`/`jobReadFrom` ikut `LEFT JOIN asesor_assignments` sehingga
  `Job.AsesorID` terisi tanpa query per baris.
- `be/internal/features/asesmenjarakjauh/adapters/postgres/jobs.go`
  filter scope di `WHERE`; scope kosong mengembalikan nol baris.
- `be/internal/features/asesmenjarakjauh/adapters/postgres/participants.go`
  `%SCOPE%` disisipkan ke CTE agregasi.
- `be/internal/platform/auth/huma_middleware.go` — `RequireOwnerOrRolesAny`
  (beberapa pemilik: asesi + asesor yang di-plotting).
- `be/internal/features/{praasesmen,apl01,apl02}/adapters/http/middleware.go`
  guard berbasis penugasan; role `asesor` dihapus dari daftar role-lolos.

## Bukti verifikasi (API :8099, data lokal)

```
asesor penugasan   GET job       -> 200
asesor lain        GET job       -> 403
asesi pemilik      GET job       -> 200
asesi lain (IDOR)  GET job       -> 403
movements / summary / video-url  -> 200 (penugasan) / 403 (bukan)
ScoreMovement, VerifyBoundary    -> 403 "you are not assigned to this assessment job"
list jobs: asesor penugasan 13, asesor lain 0, asesi 13, admin 13
list participants: asesor penugasan 1 (=penugasannya), asesor lain 0
pra-asesmen detail: asesor penugasan 200, asesor lain 403
pra-asesmen mutasi: asesor penugasan lolos guard (422 = payload uji), asesor lain 403, asesi 403
APL-01 detail: asesor penugasan 200, asesor lain 403
APL-02 by-application: asesor penugasan 404 (belum ada APL-02), asesor lain 403
```

Unit test: `domain/scope_test.go`, `adapters/http/scope_test.go`.
`go build ./... && go vet ./... && go test ./...` bersih.

## Catatan lingkungan (bukan bagian T13)

- HEAD repo sudah berisi **konflik merge ter-commit** di
  `be/internal/features/uploads/adapters/http/dto.go` dan
  `fe/src/routeTree.gen.ts`; keduanya membuat build gagal. Resolusi diambil
  ke sisi yang memuat `video`/`batas` dan kedua route asesor (keduanya nyata
  dipakai), agar verifikasi bisa dijalankan.
- Migrasi `migrations/02_asesor/0003_asesor_profile_signature.sql` belum
  diterapkan di DB lokal; tanpa itu query APL-02 gagal
  (`column ap.signature_file does not exist`). Sudah diterapkan saat verifikasi.
- `fe` typecheck masih gagal karena `@react-pdf/renderer` belum terpasang dan
  `UploadPurpose` belum memuat `signature_file` — keduanya sudah ada di HEAD,
  tidak terkait perubahan ini.

## Cara mengulang verifikasi

```bash
export PATH="/home/farharzl/.local/go-toolchain/go/bin:$PATH"
cd be && go build -o /tmp/lsp-api-test ./cmd/api
bash ../scripts/run-api-8099.sh          # API uji di :8099
docker exec -i lsp-postgres psql -U postgres -d lsp < scripts/t13-fixture.sql
# ... uji curl ...
docker exec -i lsp-postgres psql -U postgres -d lsp < scripts/t13-fixture-cleanup.sql
```
