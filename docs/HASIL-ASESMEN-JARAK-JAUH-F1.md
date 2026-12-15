# Asesmen Jarak Jauh — F1 Backend (terimplementasi)

> Status: **F1 selesai & terverifikasi** (8 Des 2026). FE (F2–F3), rubrik admin (F4), dan notifikasi (F5) belum.

## 1. Apa yang dibangun

Modul `internal/features/asesmenjarakjauh` — observasi demonstrasi terkomputerisasi
latihan tongkat Alumada, terintegrasi ke alur sertifikasi LSP. Server Alumada
(`/home/farharzl/Alumada/Machine Learning Project/web`) **tetap deploy terpisah**;
LSP memanggilnya sebagai layanan eksternal lewat adapter HTTP.

Struktur mengikuti coding standard LSP (hexagonal, 4-file Huma, raw SQL):

| Layer | File | Isi |
|---|---|---|
| domain | `domain/domain.go` | `Job`, `Movement`, `Rubric`, port `MovementAnalyzer` & `Repository`, `BolehBerskor`, `ValidasiMovements` |
| app | `app/service.go` | `CreateJob`, `GetJob`, `ListJobs`, `ListMovements`, `VerifyBoundary`, `RatifyRubric`, `ClaimPendingJob`, `ProcessClaimedJob` |
| adapter outbound | `adapters/alumada/client.go` | HTTP client → `POST /api/v1/jobs` Alumada (multipart arah keluar, sesuai §3) |
| adapter DB | `adapters/postgres/{repository,jobs,movements,rubrics}.go` | raw SQL, `GetExecutor`, `COUNT(*) OVER()`, sentinel errors |
| adapter HTTP | `adapters/http/{dto,routes,handler,errors}.go` | 6 endpoint Huma |
| adapter worker | `adapters/worker/processor.go` | antrean job: claim → download R2 → analyze → store |
| wiring | `internal/bootstrap/module_asesmenjarakjauh.go` | typed DI, compile-safe |
| migrasi | `be/migrations/11_asesmenjarakjauh/` | 4 file: types, jobs, movements, rubrics |

Konfigurasi baru: `ALUMADA_BASE_URL`, `ALUMADA_TOKEN` (opsional) di `internal/platform/config`.

## 2. Endpoint

| Method | Path | Role | Fungsi |
|---|---|---|---|
| GET | `/asesmen-jarak-jauh/categories` | semua role terdaftar | katalog kategori drill (tongkat / borgol / 12 gerakan lalu lintas) + seri + `available` (gerbang unggahan) |
| GET | `/asesmen-jarak-jauh/participants` | semua role terdaftar | daftar peserta (satu baris per akun asesi) + seri yang diunggah + `drill_categories` (`search` = nama / no. registrasi / kode permohonan) |
| GET | `/asesmen-jarak-jauh/participants/{user_id}` | semua role terdaftar | satu peserta + seluruh job (semua seri) miliknya, dikelompokkan per kategori drill di `categories[]` |
| GET | `/asesmen-jarak-jauh/jobs` | asesi (miliknya) / asesor / staff | list job + identitas peserta (`search` = nama / kode permohonan) |
| GET | `/asesmen-jarak-jauh/jobs/{job_id}` | asesi pemilik / asesor | detail job |
| POST | `/asesmen-jarak-jauh/jobs/{application_id}` | asesi | create job (object_key dari presign) |
| GET | `/asesmen-jarak-jauh/jobs/{job_id}/movements` | asesi pemilik / asesor | list movements |
| PUT | `/asesmen-jarak-jauh/jobs/{job_id}/movements/{idx}/verify` | asesor / staff | verify boundary → VERIFIED |
| GET | `/asesmen-jarak-jauh/rubrics` | semua role terdaftar | list rubrik per seri |
| PUT | `/asesmen-jarak-jauh/rubrics/{rubric_id}/ratify` | admin | ratify rubrik |

## 3. Aturan keras (dari Alumada, dipertahankan)

- **Skor teknik hanya dari batas `VERIFIED`.** `PROPOSED` (detektor/AI draft) tidak boleh berskor. `BolehBerskor()` di domain mengunci 4 gerbang: VERIFIED + GERAKAN + rubrik disahkan + jejak verifikasi lengkap.
- **Observability `null` = tidak terukur**, bukan 0. FE wajib render `N/A`.
- **Batas detektor tidak pernah `VERIFIED`.** Integration test memastikan 0 movement datang VERIFIED dari analyzer.
- **VERIFIED wajib bersih jejak.** CHECK constraint di DB menolak `boundary_source='VERIFIED'` tanpa `verified_by` + `verified_at`.
- **Skor hanya bila VERIFIED.** CHECK constraint menolak `technical_score` pada baris PROPOSED.
- **Manual mode wajib CSV batas.** 400 bila `segmentation_mode=manual` tanpa `batas_object_key`.
- **Job stuck dipulihkan.** PROCESSING >30 menit di-claim ulang oleh worker lain.
- **Non-gerakan tidak berskor.** `kind=NON_GERAKAN` tidak bisa dapat skor.
- **Object key video wajib milik pemanggil.** `ValidasiObjectKeyVideo` menuntut bentuk `uploads/video/<user_id>/<YYYY>/<MM>/<uuid>.<ext>`; prefix user lain = **403**, bentuk salah/traversal = **400**. Menutup IDOR sesuai standar §3.
  - Sisi presign: purpose `video` menghasilkan key ber-prefix user dan menolak 401 bila tak ada sesi. Purpose lama (`photo`, `ktp_file`, …) **tidak** diubah bentuknya karena key lama sudah tersimpan di apl01/apl02 — perbaikannya butuh migrasi tersendiri.

## 4b. Worker CLI (`cmd/worker`)

```bash
go run ./cmd/worker -once              # satu siklus lalu keluar (cron/uji)
go run ./cmd/worker                    # loop tiap 30s
go run ./cmd/worker -interval=5s       # loop lebih rapat
go run ./cmd/worker -jobs=false        # hanya outbox email, tanpa pipeline ML
```

Satu siklus = proses seluruh antrean job asesmen jarak jauh (`RunOnce`) lalu
outbox email. Kegagalan satu job tidak menghentikan siklus; job ditandai
`FAILED` + `error_message` agar terlihat di API, bukan menggantung `PROCESSING`.

## 4. Hasil verifikasi (8 Des 2026)

| Pemeriksaan | Hasil |
|---|---|
| `go build ./...` | OK |
| `go vet ./...` | OK |
| `go test ./...` | OK (domain 13 subtest + paket lama) |
| Migrasi ke Postgres (`192.168.100.14`) | 3 tabel + 1 view |
| Integration test (Postgres + Alumada nyata, video D01 seri 1) | **PASS** — 33 movements, fps=30, `segmentation_unverified`, deklarasi `match` |
| HTTP E2E manual | 11/11 kasus sesuai harapan |

### Detail 11 kasus HTTP (server lokal, `DISABLE_AUTH=true`)

| # | Kasus | Harapan | Hasil |
|---|---|---|---|
| 1 | GET job sebagai asesor | 200 | 200 |
| 2 | GET movements `limit=3` | 200, 3 item | 200, 3 item |
| 3 | GET rubrics | 200, kosong | 200, `total: 0` |
| 4 | GET jobs sebagai asesi | hanya job miliknya | hanya milik `user_id` tersebut |
| 5 | POST `manual` tanpa batas | 400 | 400 `invalid segmentation data` |
| 6 | GET job tidak ada | 404 | 404 |
| 7 | PUT verify movement 1 (asesor) | 200 VERIFIED | 200 |
| 8 | PUT verify movement 1 lagi | 409 locked | 409 |
| 9 | PUT verify sebagai asesi | 403 | 403 |
| 10 | PUT verify idx 999 | 404 | 404 |
| 11 | PUT verify confidence `SANGAT_YAKIN` | 422 | 422 |

Catatan: kasus 1–2 memakai job `G4HEAgDVBsmdwXqvUcAMGd` hasil integration test.

### Bug yang ditemukan & diperbaiki saat verifikasi

- `SQLSTATE 42P08` di `UpdateJobStatus` — parameter `$2` dipakai sebagai enum dan teks sekaligus. Diperbaiki dengan cast eksplisit `$2::remote_job_status` / `$2::text`.
- `SQLSTATE 42P18` di `VerifyMovement` — parameter `$3` tidak bertipe. Diperbaiki dengan `$3::boundary_confidence` dan penomoran parameter yang benar.
- Job tertahan `PROCESSING` saat worker mati di tengah. Diperbaiki: claim ulang job PROCESSING >30 menit.

## 5. Yang belum (F2–F5)

- **F2 FE asesi**: upload video ke R2 (presign), daftar job miliknya.
- **F3 FE asesor**: pemutar video + timeline 2 lapis + editor verifikasi batas (port komponen `MovementTimeline`/`MovementPanel` dari Alumada `web/frontend`).
- **F4 Rubrik + KUK**: CRUD rubrik admin (saat ini hanya list + ratify; INSERT masih manual ke DB), peta gerakan → KUK via `application_instruments`, perhitungan skor.
- **F5 Outbox**: notifikasi email/SSE saat job DONE (pola `outbox_events` + worker).
- **Uji confound kamera & antar-anotator** (F0 Alumada) belum dijalankan.
- **R2 dev**: `R2_*` kosong di `be/.env`, sehingga jalur unduh worker belum bisa diuji lokal; integration test memakai bytes video langsung.
