# T04 — Persistensi permanen: potret hasil AI, bukti, riwayat asesor, integritas video

Status: **selesai, terverifikasi terhadap Postgres nyata dan API berjalan** (`:8099`).

## Masalah yang diselesaikan

Tabel `0005_remote_assessment_ai_results.sql` menyimpan hasil AI sebagai
**proyeksi** yang di-upsert. Itu benar untuk tampilan, salah untuk bukti:

- Menjalankan engine ulang menimpa angka run sebelumnya tanpa jejak.
- `remote_assessment_movements` hanya menyimpan keadaan SEKARANG — tidak ada
  riwayat siapa mengubah apa, kapan, dan mengapa.
- Tidak ada hash video. "Gerakan idx 2 pada 12,4 s" hanya punya arti selama
  berkasnya tidak berubah; satu byte berubah dan seluruh bukti kehilangan
  rujukan tanpa ada yang tahu.
- Tidak ada tempat menyimpan nilai provenance yang menentukan hasil
  (`model_version`, `seq_len`, `stride`, `best_epoch`, `fps_used`). Dua laporan
  dengan angka berbeda tidak bisa dipertanggungjawabkan tanpa itu.

## Empat tabel + satu view

| Objek | Sifat | Penulis |
|---|---|---|
| `remote_assessment_ai_runs` | **immutable** (trigger tolak UPDATE/DELETE) | worker, satu baris per run |
| `remote_assessment_ai_evidence` | immutable isi; baris mengikuti daur hidup gerakan | worker |
| `remote_assessment_assessor_reviews` | **append-only** (trigger tolak UPDATE/DELETE) | asesor |
| `remote_assessment_decision_audit` | **append-only** | service, semua tindakan |
| `remote_assessment_ai_vs_assessor` (view) | baca | — |

Kolom integritas ditambahkan ke `remote_assessment_jobs`:
`source_sha256`, `source_bytes`, `hash_algo`.

## Aturan yang ditegakkan di skema

Sengaja `RAISE EXCEPTION` di trigger, bukan aturan lapisan aplikasi: satu
`UPDATE` dari `psql` atau kode baru tidak boleh bisa menghapus bukti, dan
lapisan aplikasi selalu bisa dilewati.

- `raa_tolak_mutasi()` menolak UPDATE/DELETE pada `ai_runs`, `assessor_reviews`,
  dan `decision_audit` (SQLSTATE `23001`).
- `ck_remote_jobs_source_sha`: hash wajib hex huruf kecil 64 karakter. Hash
  huruf besar atau terpotong membuat perbandingan selalu gagal dan menyamarkan
  penyebabnya sebagai "video berubah".
- `ck_raa_reviews_supersedes`/`ck_raa_reviews_koreksi_menunjuk`: `decision =
  'corrected'` **wajib** punya `supersedes_id`. Yang wajib untuk koreksi bukan
  alasan, melainkan rujukan ke apa yang dikoreksi — tanpa itu koreksi tidak bisa
  dibandingkan dengan aslinya.
- `ck_raa_reviews_alasan`: alasan boleh NULL, tidak boleh string kosong/spasi.
- `fk_raa_evidence_movement`: FK komposit `(job_id, idx)` ke movements. Bukti
  yang tidak menunjuk gerakan nyata ditolak database.
- Koreksi berantai: `supersedes_id` menunjuk baris sebelumnya, `seq` unik per
  `(job_id, idx)` dan naik.

Keputusan penting mengenai CASCADE vs RESTRICT:

- **Bukti** memakai `ON DELETE CASCADE` ke movements, karena bukti mengikuti
  daur hidup gerakan saat job dianalisis ulang. Salinan lengkapnya tetap ada di
  `remote_assessment_ai_runs.ai_evidence` yang immutable — menghapus baris tidak
  menghapus riwayat.
- **Riwayat asesor** memakai `ON DELETE RESTRICT`. Gerakan yang sudah pernah
  diputuskan asesor tidak boleh hilang diam-diam. `InsertMovements` memeriksa
  ini lebih dulu dan mengembalikan `ErrMovementLocked` dengan pesan yang jelas,
  bukan pelanggaran constraint yang tidak menjelaskan apa pun.

## Bagian kode

- `be/internal/features/asesmenjarakjauh/domain/persistence.go`
  `AIRun`, `AIEvidence`, `AssessorReview`, `DecisionAudit`, `HashMovements`,
  `SHA256Hex`, `ValidasiAIRun`, `ValidasiAIEvidence`, `ErrMovementLocked`,
  `ErrInvalidRunSeq`.
- `app/persistence.go` — `SimpanPotretAI`, `CatatKeputusanAsesor`,
  `GetRiwayatVerifikasi`, `PeriksaIntegritasVideo`, `catatAudit`.
- `adapters/postgres/persistence.go` — `SaveAIRun`, `SaveEvidence`,
  `SaveAssessorReview`, `ListAssessorReviews`, `ListAudit`, `ListEvidence`,
  `GetLatestAIRun`, `SetJobVideoHash`, `GetJobVideoHash`.
- `adapters/http/persistence.go` — `GetRiwayat`, `GetIntegritas`; DTO di
  `dto.go`, route di `routes.go`, pemetaan error di `errors.go`.
- `adapters/alumada/client.go` — mengisi `seq_len`, `stride`, `best_epoch`,
  `model_version` dari sidecar, bukan dari nilai bawaan LSP.
- `be/migrations/11_asesmenjarakjauh/0006_remote_assessment_persistence.sql`.
- `app/service.go` — `ScoreMovement` mencatat review + audit di dalam transaksi.
  Saat hash video belum ada, hash dihitung dari **video yang benar-benar
  dianalisis**, bukan dari isi storage saat dibaca kemudian.

## Endpoint

```
GET /asesmen-jarak-jauh/jobs/{job_id}/riwayat[?idx=N]
GET /asesmen-jarak-jauh/jobs/{job_id}/integritas
```

`riwayat` mengembalikan `hasil_ai` (run terakhir), `riwayat_asesor`,
`audit`, `bukti`, dan blok hash video, dengan `catatan_pemisahan` yang menyatakan
hasil AI bukan keputusan akhir. `idx` memakai `default:-1` karena Huma menolak
parameter bertipe pointer (panic saat registrasi route); `0` tetap sah sebagai
gerakan pertama.

## Verifikasi yang dijalankan

Unit + integrasi:

```
go build ./... && go vet ./... && go vet -tags integration ./...   bersih
go test ./...                                                     lulus
domain/persistence_test.go           aturan run_seq & validasi bukti
app/persistence_test.go              pemisahan jalur AI vs asesor
adapters/http/scope_test.go          scopeFor per peran
persistence_integration_test.go      Postgres nyata (7 skenario)
ai_integration_test.go               rubrik draf ditolak, unobservable tersimpan
```

`TestPersistensi` lulus dan membuktikan, dengan data nyata:

```
run tersimpan: seq=2 sha=0a3b797e...137aba
UPDATE pada potret hasil AI  -> ditolak trigger (23001)
DELETE pada potret hasil AI  -> ditolak trigger (23001)
bukti tanpa rentang frame    -> ditolak (ValidasiAIEvidence)
bukti ke gerakan idx 9999    -> ditolak FK
koreksi: seq 1 -> 2, supersedes_id menunjuk baris pertama
baris pertama tetap utuh (correction_reason NULL)
UPDATE/DELETE pada riwayat   -> ditolak trigger
audit berisi ai_run_stored, assessor_decision:scored, assessor_decision:corrected
hash acuan 5929062c... ; ubah satu byte -> cocok=false
```

Terhadap API hidup (`:8099`, storage lokal, job `5H9csuVBroWuqhLTQBHGWx`):

```
GET .../riwayat      asesi pemilik      200  (hasil_ai run_seq 1, 2 baris riwayat,
                                             supersedes_id benar, audit lengkap)
GET .../riwayat      asesi lain (IDOR)  403
GET .../riwayat      asesor penugasan   200
GET .../riwayat      asesor lain        403  "you are not assigned to this assessment job"
GET .../riwayat      admin              200
GET .../integritas   berkas utuh        cocok=true,  hash_baru_disimpan=false
GET .../integritas   ubah satu byte     cocok=false, catatan "rentang frame pada
                                        bukti tidak lagi menunjuk adegan yang sama"
```

Angka hash di atas berasal dari isi berkas `uploads/video/.../HSEgqfxDcKhePygsuCDvbn.mp4`
(20 byte, `printf 'konten-video-uji-t04'`), bukan angka karangan: `sha256sum`
pada berkas yang sama mengembalikan `5929062c...` sebelum dan sesudah uji
mengembalikan berkasnya.

## Cara mengulang verifikasi

```bash
export PATH="/home/farharzl/.local/go-toolchain/go/bin:$PATH"
cd be && go build -o /tmp/lsp-api-t04 ./cmd/api
bash ../scripts/run-api-t04.sh     # API uji di :8099, storage lokal /tmp/lsp-storage
set -a && . ./.env && set +a
TEST_POSTGRES_DSN="$POSTGRES_DSN_LOCAL" \
TEST_JOB_ID=5H9csuVBroWuqhLTQBHGWx \
TEST_ASSESSOR_ID=axXDwSXCuEND7m9a6vhkC7 \
  go test -tags integration -run TestPersistensi -v ./internal/features/asesmenjarakjauh/
```

## Yang belum dikerjakan

- **Worker belum memanggil `SimpanPotretAI`.** Semua jalur sudah ada dan teruji,
  tetapi worker masih hanya menyimpan movements; potret AI saat ini ditulis dari
  uji. Menyambungnya butuh penyediaan bukti per indikator dari engine.
- **UI belum menampilkan riwayat/integritas.** Endpoint siap.
- **Hash belum diverifikasi di jalur unggah.** `SetJobVideoHash` dipanggil saat
  analisis; permintaan hash saat unggah akan menutup jendela antara unggah dan
  analisis.
- **`batas_sha256`** belum diisi: perlu hash file batas yang disimpan, yang
  belum ada di jalur detektor.
