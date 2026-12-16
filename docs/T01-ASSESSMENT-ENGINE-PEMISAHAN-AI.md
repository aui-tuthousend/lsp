# T01 — Assessment Engine: Pemisahan Hasil AI dari Verifikasi Asesor

Status: selesai untuk sisi engine (Python) dan penyimpanan (Go).

## Masalah yang diselesaikan

Sebelum T01, modul asesmen jarak jauh sudah punya jalur penilaian asesor
(`ScoreMovement` → `remote_assessment_movements.technical_score`) tetapi **tidak
punya tempat untuk hasil analisis AI**. Konsekuensinya:

- Tidak ada hasil per indikator — hanya satu angka per gerakan yang diisi manusia.
- Tidak ada status `unobservable`. Indikator yang tidak bisa diamati tidak punya
  representasi, sehingga jalur termudah adalah mengisinya 0.
- Tidak ada jejak bukti (rentang frame, clip) yang bisa dipakai memotong klip.
- Menyimpan hasil AI di kolom yang sama dengan penilaian asesor berarti satu
  UPDATE yang salah dapat menimpa keputusan manusia.

## Bentuk pemisahan

| | Hasil AI | Penilaian asesor |
|---|---|---|
| Tabel | `remote_assessment_ai_results`, `remote_assessment_ai_indicators`, `remote_assessment_ai_summaries` | `remote_assessment_movements` (`technical_score`, `indicator_scores`, `scored_by`) |
| Penulis | engine (worker), setelah rubrik disahkan | asesor lewat `ScoreMovement` |
| Nama kolom skor | `ai_score` / `ai_technical_score` | `technical_score` |
| Keputusan lulus | tidak ada | milik asesor (di luar modul) |
| Endpoint baca | `GET /asesmen-jarak-jauh/jobs/{job_id}/hasil-ai` | `GET /asesmen-jarak-jauh/jobs/{job_id}/summary` |
| Endpoint tulis | tidak ada (sengaja) | `PUT .../movements/{idx}/score` |

`remote_assessment_score_comparison` menampilkan keduanya berdampingan, dengan
kolom konstan `ai_is_final_decision = false`. Kolom itu ada supaya klien tidak
punya jalan menyimpulkan kelulusan dari `ai_technical_score`.

Tidak ada endpoint tulis untuk hasil AI. Hasil ditulis worker setelah engine
selesai; membuka endpoint tulis memungkinkan klien memasukkan "hasil AI"
karangan.

## Aturan yang ditegakkan

Berlaku di tiga lapis — engine, domain/service, dan skema DB — supaya satu
lapisan yang lalai tidak membuka jalan.

1. **Unobservable tanpa nilai.** `nilai = NULL` DAN `alasan_unobservable` wajib
   terisi. CHECK `ck_raa_ai_indicators_unobservable` menolak baris yang
   melanggar, termasuk `nilai = 0`.
2. **Terukur wajib punya nilai.** `ck_raa_ai_indicators_observed` menolak status
   `compliant`/`needs_improvement` tanpa nilai.
3. **Coverage di bawah ambang → skor tidak terbit.** `ai_score = NULL`,
   status `incomplete`, alasan tercatat di `penolakan`.
4. **Skor AI hanya pada batas terverifikasi.** `ValidasiAIMovement` menolak
   `ai_score` bila `boundary_source != VERIFIED`, sama seperti aturan asesor.
   Detektor batas hanya F1@14f 0,263.
5. **Rubrik belum disahkan → ditolak.** `SimpanHasilAI` mengembalikan
   `ErrRubricNotSah` (HTTP 422). Bukan disimpan dengan skor null — hasil draf
   yang tercampur di tabel yang sama tidak bisa dibedakan kemudian.
6. **Gerakan tanpa label ditolak** (`ErrAINoRubricForMovement`): menilai tanpa
   rubrik berarti mengarang kriteria.
7. **Fail-closed pada status tak dikenal** di domain, dan status baru di skema DB
   harus ditambahkan eksplisit (CHECK + konstanta).
8. **Seluruh gerakan divalidasi sebelum satu baris pun ditulis**, supaya tidak
   ada laporan setengah jadi yang tampak lengkap.

## Bukti ketertelusuran

Setiap temuan membawa:

- `timestamp_start` / `timestamp_end` — detik pada video sumber.
- `frame_start` / `frame_end` — rentang frame. Dipakai untuk memotong klip
  secara deterministik; dua gerakan berdekatan bisa berbagi detik yang sama
  setelah pembulatan.
- `clip_ref` — `<job_id>:<movement_idx>`, menunjuk segmen bukti.
- `error_code` + `rekomendasi` untuk temuan yang menyimpang.

`MovementSegment` kini menerima `frame_start`/`frame_end`, dan CLI mengisinya
dari kolom CSV atau dari `detik × fps`. Tanpa ini `frame_start` bernilai null —
terbukti saat uji pertama sebelum perbaikan.

## Lapisan pengukuran (baru: `measurement.py`)

Engine sebelumnya menerima `Measurement` jadi dari luar, sehingga tidak ada kode
yang benar-benar **menghasilkan** pengukuran dari video. `measurement.py` menutup
celah itu: baris pose → `Measurement` per indikator.

Aturan yang dijaga di lapisan ini:

- **Tidak ada nilai pengganti.** Landmark kurang → `value=None` + alasan yang
  menyebut nama landmark dan jumlah frame.
- **`observability` per indikator**, bukan global: proporsi frame di mana SELURUH
  landmark yang dibutuhkan indikator itu terlihat. Indikator bertumit bernilai 0
  walau bahu terlihat sempurna.
- **Rubrik tanpa `definisi_ukur` tidak diukur** (`stabilitas_pergelangan_kaki`).
- **Sisi acuan belum ditetapkan SOP → unobservable.** Rubrik berisi "menunggu
  SOP" untuk `lengan_acuan`/`kaki_acuan`; memilih sisi sendiri berarti mengarang
  indikator. `loader.py` kini meneruskan field itu apa adanya (sebelumnya tidak
  dibaca sama sekali).
- **Skala panjang = panjang torso per frame**, bukan piksel, sesuai aturan proyek.

Indikator yang sengaja belum punya pengukur, beserta sebabnya, tercatat di
`TANPA_PENGUKUR` — bukan tersembunyi di cabang `if`:
`orientasi_tongkat` (modul deteksi tongkat belum ada),
`stabilitas_pergelangan_kaki` (definisi_ukur kosong).

## Temuan nyata saat mengerjakan T01

1. **Semua rubrik di repo berstatus `draf`** dan **7–10 indikator belum punya
   `target`** per seri. Engine menolak keras (`RubricRejected`) — ini perilaku
   yang benar, bukan bug. Artinya: **T01 belum bisa dipakai operasional sampai
   instruktur mengesahkan rubrik dan mengisi target.** Daftarnya:
   `python3 -m assessment.cli --rubric <seri>.json --target-hilang`.
2. **`BODY_POINTS` pipeline pose berhenti di ankle**, tidak mengekstrak tumit.
   Karena itu `kedalaman_kuda_kuda` selalu `unobservable` dengan alasan eksplisit
   — bukan ditebak dari pergelangan kaki.
3. **Semua 68 klip memakai `boundary_source=PROPOSED`** pada jalur detektor, jadi
   skor teknik belum bisa terbit sampai reviewer memverifikasi batas. Ini konsisten
   dengan desain, tetapi berarti hasil AI untuk klip yang belum diverifikasi hanya
   berisi pengukuran + status, tanpa `ai_score`.

## Verifikasi yang dijalankan

```
Engine Python (web/sidecar):
  assessment/tests/test_assessment.py    53 lulus, 0 gagal
  assessment/tests/test_measurement.py   47 lulus, 0 gagal  (baru)

Backend Go:
  go build ./... && go vet ./... && go vet -tags integration ./...   bersih
  go test ./...                                                     lulus
  domain/ai_test.go         8 uji aturan indikator & gerakan
  app/ai_test.go            8 uji pemisahan & gerbang rubrik
  ai_integration_test.go    uji terhadap Postgres nyata
```

Uji integrasi membuktikan, dengan data nyata:

```
rubrik draf menolak dengan benar: rubric is not yet ratified (still draft)
alasan unobservable tersimpan: landmark left_heel/right_heel tidak diekstrak
  pipeline pose (0 dari 90 frame)
skema menolak unobservable bernilai: violates check constraint
  ck_raa_ai_indicators_unobservable (SQLSTATE 23514)
```

Uji end-to-end terhadap API hidup (`:8099`, data lokal):

```
GET /asesmen-jarak-jauh/jobs/{J}/hasil-ai
  asesi pemilik    200
  asesi lain       403
  asesor penugasan 200
  asesor lain      403
  admin            200
  manager          200
  validator        200

Respons memuat: ai_technical_score 78.5, coverage 0.92,
  indikator postur_torso_tegak nilai 22.5 (needs_improvement, frame 30–120,
  clip_ref "<job>:1"), indikator kedalaman_kuda_kuda nilai null
  (unobservable + alasan), keputusan_akhir false.

View perbandingan untuk job yang sama:
  ai_technical_score 78.5 | asesor_technical_score NULL
  scored_movements 0 dari 7 | ai_is_final_decision false
```

Baris terakhir itu inti T01: hasil AI ada dan terbaca, penilaian asesor tetap
kosong, dan sistem tidak menyatakan kelulusan.

## Yang belum dikerjakan

- **Sambungan worker → engine.** Worker saat ini hanya memanggil analyzer Alumada
  (`/api/v1/jobs`) dan menyimpan movements. Engine penilaian belum dipanggil dari
  worker; saat ini dijalankan lewat CLI (`assessment.cli --lsp-json`). Menyambung
  otomatis butuh keputusan bentuk pemanggilan (subprocess vs HTTP sidecar) dan
  penyediaan baris pose di sisi LSP.
- **Penyimpanan baris pose.** Engine butuh baris pose untuk mengukur; LSP belum
  menyimpannya (hanya movements). Pilihan: simpan CSV pose per job di storage,
  atau minta sidecar mengembalikannya.
- **UI.** Frontend belum menampilkan hasil AI. Endpoint sudah siap.
- **ICES/PSE untuk tongkat.** `orientasi_tongkat` menunggu modul deteksi tongkat.

## Berkas

Python (`Machine Learning Project/web/sidecar/assessment/`):
- `measurement.py` — baru, 900 baris, lapisan pose → Measurement.
- `contract.py` — `frame_start`/`frame_end` di `MovementSegment`, `Finding`,
  `MovementAssessment`; `lengan_acuan`/`kaki_acuan` di `IndicatorDef`.
- `assessment_engine.py` — `assess_from_pose`, `clip_prefix`, `_clip_ref`.
- `loader.py` — meneruskan `lengan_acuan`/`kaki_acuan` apa adanya.
- `cli.py` — `--pose`, `--fps`, `--job-id`, `--lsp-json`; `baca_segmen` mengisi
  rentang frame.
- `tests/test_measurement.py` — baru, 47 uji.

Go (`be/internal/features/asesmenjarakjauh/`):
- `domain/domain.go` — `AIIndicator`, `AIMovement`, `AISummary`, `ValidasiAIIndicator`,
  `ValidasiAIMovement`, error `ErrAI*`.
- `domain/ai_test.go`, `app/ai_test.go`, `ai_integration_test.go` — baru.
- `adapters/postgres/ai_results.go` — baru, `SaveAIResult`/`SaveAISummary`/
  `ListAIMovements`/`GetAISummary`, tidak menyentuh tabel movements.
- `app/service.go` — `SimpanHasilAI`, `GetHasilAI`, `pastikanRubrikDisahkan`.
- `adapters/http/{dto,handler,routes,errors}.go` — DTO, `GetHasilAI`, route,
  pemetaan error.
- `migrations/11_asesmenjarakjauh/0005_remote_assessment_ai_results.sql` — baru.
