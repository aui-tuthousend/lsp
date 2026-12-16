# T17 — Gerbang Rubrik Jalur Worker & Pemisahan Kontrak Indikator AI dari Kriteria LSP

Status: selesai dan teruji terhadap Postgres nyata serta API yang berjalan.

## 1. Masalah yang diselesaikan

Sebelum T17, jalur worker menyimpan hasil engine Alumada lewat
`SimpanPotretAI` tanpa pernah membaca tabel `remote_assessment_rubrics`.
Dua akibatnya:

1. **Status rubrik di potret AI adalah klaim engine.** Kolom
   `remote_assessment_ai_runs.rubric_status` berisi nilai kiriman engine
   (`"disahkan_instruktur"`) — status rubrik **Alumada**, bukan status
   pengesahan rubrik **LSP**. Tidak ada satu pun pemeriksaan yang mencegah
   angka teknik menjadi skor penilaian.
2. **Dua kosakata yang tidak pernah diukur perbedaannya.** Engine mengirim 21
   indikator berbasis pose/kinematik; rubrik LSP menyimpan 7 kriteria. Tidak
   ada mekanisme yang menyatakan keduanya berbeda entitas, sehingga konversi
   berdasarkan kemiripan nama (`orientasi_tongkat` → `sudut_tongkat`,
   `keseimbangan_pasca_mendarat` → `keseimbangan`) tetap mungkin dilakukan
   tanpa terlihat.

T17 tidak memetakan keduanya. Pemetaan substantif adalah T19 dan wajib
divalidasi instruktur. Yang dikerjakan T17 adalah memastikan ketiadaan
pemetaan itu **tidak berubah diam-diam menjadi skor**.

## 2. Perubahan skema (migrasi `0007` dan `0008`)

### 2.1 Dua status rubrik yang dipisahkan

| Kolom | Sumber | Arti |
|---|---|---|
| `rubric_status` | payload engine | klaim engine tentang rubrik **Alumada** (provenance) |
| `lsp_rubric_id` | `remote_assessment_rubrics.id` | rubrik LSP yang menaungi gerakan |
| `lsp_rubric_status` | `remote_assessment_rubrics.status_pengesahan` | `draf` \| `disahkan` \| `NULL` |

`lsp_rubric_status` **nullable dengan sengaja**. `NULL` berarti *tidak
diketahui* — run tersimpan sebelum T17, atau rubrik LSP untuk gerakan itu tidak
ada. Menuliskan nilai default di sini berarti mengarang fakta pengesahan.
Constraint `ck_raa_ai_summaries_lsp_status` / `ck_raa_ai_runs_lsp_rubric_status`
hanya menerima `draf`, `disahkan`, atau `NULL`.

### 2.2 Penanda status pemetaan

```sql
remote_assessment_ai_runs.indicator_map_status   varchar(20) NOT NULL DEFAULT 'belum_dipetakan'
remote_assessment_ai_summaries.indicator_map_status varchar(20) NOT NULL DEFAULT 'belum_dipetakan'
```

Nilai sah: `belum_dipetakan` | `dipetakan`. Default `belum_dipetakan` bukan
kehati-hatian berlebihan: sampai T19 disahkan instruktur, **setiap** run memang
belum punya pemetaan. Default permisif akan menyembunyikan celah ini sampai ada
skor terbit.

### 2.3 Kosakata indikator AI sebagai daftar tertutup

`remote_assessment_ai_indicator_vocab` diisi 21 baris dari
`implementation/03-rubric/rubrics/seri1..4.json` (repo Alumada). Tabel ini
**bukan pemetaan**: tidak ada kolom yang menghubungkannya ke
`remote_assessment_rubrics.indicators`. Gunanya membuat perbedaan kosakata
**terukur**:

```
kosakata: 21 indikator AI vs 7 kriteria LSP, irisan 0
```

Nilai `satuan` dipertahankan apa adanya dari rubrik Alumada, termasuk yang
terlihat janggal (`torso` sebagai satuan jarak). Membetulkannya di sini akan
membuat perbandingan berikutnya membandingkan tebakan LSP dengan engine.

### 2.4 Larangan di tingkat DB

`remote_assessment_movements` mendapat `ai_derived` dan `ai_source_run_id`, plus
trigger `raa_tolak_skor_dari_ai`:

- `ai_derived = true` tanpa `ai_source_run_id` → ditolak
- `ai_derived = true` pada `boundary_source <> 'VERIFIED'` → ditolak
- `ai_derived = true` dengan `scored_by` terisi → ditolak

Ditegakkan di DB, bukan hanya di Go, karena inilah klaim yang paling merusak
bila dilanggar: angka teknik muncul di `technical_score` seolah-olah asesor
yang menilainya.

## 3. Gerbang di kode

### `domain/kontrak_ai.go`

Pemisahan tipe, bukan hanya nama kolom:

```go
type IndikatorAI struct { IndicatorID, Nama, Satuan string }
type KriteriaLSP = RubricIndicator
```

Keduanya sengaja **tidak** punya metode konversi. Mengisi `[]IndikatorAI` ke
parameter `[]RubricIndicator` gagal saat build, bukan saat skor terbit.

`PeriksaGerbangRubrikAI(rubric, label, mapStatus)` mengembalikan
`HasilGerbangRubrik{BolehMenerbitkanSkor, Alasan}`. Urutan gerbang dari yang
paling mendasar:

1. `mapStatus` dikenal? (`MapStatusSah`)
2. pemetaan sudah ada? (`belum_dipetakan` → tolak, sebut T19)
3. rubrik LSP ada?
4. status rubrik `disahkan`? (dibandingkan eksplisit, bukan `!= "draf"`)
5. rubrik punya kriteria?

`PeriksaRubrikLSP` dipisah dari `PeriksaGerbangRubrikAI` supaya pemanggil bisa
melaporkan dua sebab berbeda secara terpisah — "rubrik draf" dan "pemetaan
belum ada" adalah masalah dengan pemilik berbeda (instruktur vs T19).

### `app/ai_worker_gate.go`

`gerbangRubrikWorker` memanggil `GetRubricBySeriesMovement` untuk **setiap**
label gerakan pada run:

- label tanpa rubrik → `LabelTanpaRubrik`
- rubrik tidak sah → `LabelTidakSah`
- kegagalan DB → **galat**, bukan penolakan (menyimpannya sebagai "tidak ada
  rubrik" akan mencatat fakta palsu ke potret immutable)

`RubricID` hanya diisi bila seluruh label menunjuk rubrik yang sama; bila
berbeda, `NULL` — satu kolom tidak bisa mewakili semuanya dan menuliskan salah
satunya berarti mengarang.

`cabutSkorRubrik` mengosongkan **skor rubrik**:

| Dicabut | Tidak dicabut |
|---|---|
| `summary.ai_technical_score` | `indicator.nilai` |
| `movement.ai_score` | `indicator.skor_0_1` |
| status `completed` → `incomplete` | `indicator.bobot_rubrik` |
| | `coverage`, `observability`, `alasan_unobservable`, bukti |

## 4. Dua temuan saat verifikasi

Keduanya ditemukan karena uji dijalankan terhadap Postgres nyata, bukan karena
membaca kode.

### 4.1 Mencabut skor melanggar invariant T01 (`completed` wajib berskor)

Percobaan pertama mencabut `ai_score` tetapi membiarkan `status = completed`.
Penyimpanan gagal:

```
completed AI movement must carry a score
```

Akar masalah: `ValidasiAIMovement` menolak `completed` tanpa skor — "selesai"
berarti penilaian lengkap, bukan klasifikasi berhasil. Perbaikan: pencabutan
ikut menurunkan status ke `incomplete`. Gerakan itu memang belum lengkap; yang
ada hanya observasinya.

### 4.2 `skor_0_1` bukan skor rubrik

Percobaan kedua mencabut `skor_0_1` per indikator. Constraint T01
`ck_raa_ai_indicators_observed` menolak:

```
violates check constraint "ck_raa_ai_indicators_observed"
```

Dan constraint itu benar: `skor_0_1` adalah hasil pengukuran indikator terhadap
definisi ukur Alumada (0..1 terhadap toleransi), hidup di baris indikator. Skor
kriteria LSP adalah `technical_score` pada movements dan `ai_technical_score`
pada summary, keduanya berskala 0..100.

Mencabut `skor_0_1` akan **menghapus pengukuran**, tepat kebalikan dari tujuan
T17. Pencabutan dibatasi pada dua kolom skor rubrik.

Batas ini sekarang terkunci di uji: `TestGerbangWorker_MencabutSemuaBentukSkor`
gagal bila `skor_0_1` ikut tercabut.

## 5. Bukti

### 5.1 Uji unit

```
ok  lsp/internal/features/asesmenjarakjauh/domain
ok  lsp/internal/features/asesmenjarakjauh/app
ok  lsp/internal/features/asesmenjarakjauh/adapters/http
```

`domain/kontrak_ai_test.go` (13 uji):

| Uji | Klaim |
|---|---|
| `TestRubrikDrafTidakBolehTerbit` | draf menolak pada kedua status pemetaan |
| `TestTanpaPemetaanTidakBolehTerbit` | rubrik **disahkan** + tanpa pemetaan tetap menolak |
| `TestTanpaRubrikTidakBolehTerbit` | tanpa rubrik menolak |
| `TestStatusPemetaanTakDikenalDitolak` | nilai baru tidak lolos diam-diam |
| `TestRubrikTanpaKriteriaDitolak` | rubrik kosong menolak |
| `TestJalurSahHanyaBilaKeduanyaTerpenuhi` | gerbang tidak terlalu ketat |
| `TestKosakataTidakBeririsan` | irisan 0 diukur, bukan diasumsikan |
| `TestNamaMiripTetapBerbeda` | 3 pasangan nama mirip tetap berbeda |

`app/ai_worker_gate_test.go` (6 uji), termasuk
`TestGerbangWorker_PayloadTidakBisaMemalsukanStatusRubrik`: engine mengirim
`"rubric_status": "disahkan"` tetapi rubrik LSP draf — yang tersimpan tetap
`draf`, dan skor tidak terbit.

### 5.2 Uji integrasi Postgres (`TestGerbangRubrikWorkerPostgres`)

```
rubrik LSP: id=rb04s4g4000000000000000004 status=disahkan
observasi tetap: nilai=0.45, skor_0_1=0.92, skor rubrik=NULL
trigger menolak: ERROR: baris bertanda ai_derived wajib menyebut ai_source_run_id (idx 0)
kosakata: 21 indikator AI vs 7 kriteria LSP, irisan 0
--- PASS
```

### 5.3 Bukti endpoint `GET /hasil-ai` (API hidup `:8090`)

```json
{
  "rubric_status": "disahkan_instruktur",
  "lsp_rubric_id": "rb04s4g4000000000000000004",
  "lsp_rubric_status": "disahkan",
  "indicator_map_status": "belum_dipetakan",
  "ai_technical_score": null,
  "status": "incomplete",
  "penolakan": ["pemetaan indikator AI ke kriteria LSP belum ada (T19), sehingga skor rubrik tidak diterbitkan dari hasil AI"]
}
```

Tiga hal yang dibuktikan baris ini:

1. `rubric_status` (klaim engine) dan `lsp_rubric_status` (fakta DB) tampil
   terpisah dengan nilai berbeda.
2. `ai_technical_score` **NULL** meski engine mengirim `3.5` dan rubrik LSP
   berstatus `disahkan`.
3. Alasan penolakan menyebut pemilik pekerjaan (T19), bukan "unknown error".

Endpoint `/hasil-ai` sebelumnya **tidak** menampilkan `lsp_rubric_status` sama
sekali — hanya `disahkan_instruktur` tanpa pembeda, yang justru menciptakan
kebingungan yang harus dihilangkan T17. Kolom ditambahkan ke
`remote_assessment_ai_summaries` dan DTO.

## 6. Pemisahan `skor_0_1` vs skor rubrik

Ringkas, karena inilah batas yang paling mudah salah:

| Kolom | Skala | Pemilik | Dicabut T17? |
|---|---|---|---|
| `remote_assessment_ai_indicators.skor_0_1` | 0..1 | pengukuran indikator Alumada | **tidak** |
| `remote_assessment_ai_indicators.bobot_rubrik` | 0..1 | bobot rubrik Alumada | tidak |
| `remote_assessment_ai_results.ai_score` | 0..100 | skor kriteria LSP | **ya** |
| `remote_assessment_ai_summaries.ai_technical_score` | 0..100 | skor kriteria LSP | **ya** |

## 7. Yang tidak dikerjakan (batas T17)

- **Pemetaan 21 indikator → 7 kriteria** — milik T19, wajib divalidasi
  instruktur. T17 hanya menyediakan gerbang dan penanda.
- **UI hasil AI** — endpoint sudah menampilkan `lsp_rubric_status` dan
  `indicator_map_status`; `fe/` belum memakainya.
- **Finalisasi rubrik** — hanya instruktur. Status rubrik di DB saat ini:
  4 `disahkan` (seri4 `s4_g1..s4_g4`), 12 `draf`.

## 8. Berkas

**Baru**
- `be/migrations/11_asesmenjarakjauh/0007_ai_indicator_vs_lsp_criteria.sql`
- `be/migrations/11_asesmenjarakjauh/0008_ai_indicator_vocab_seed.sql`
- `be/internal/features/asesmenjarakjauh/domain/kontrak_ai.go`
- `be/internal/features/asesmenjarakjauh/domain/kontrak_ai_test.go`
- `be/internal/features/asesmenjarakjauh/app/ai_worker_gate.go`
- `be/internal/features/asesmenjarakjauh/app/ai_worker_gate_test.go`
- `be/internal/features/asesmenjarakjauh/gerbang_rubrik_integration_test.go`

**Diubah**
- `domain/domain.go` — `AISummary.LSPRubricID/LSPRubricStatus/IndicatorMapStatus`
- `domain/persistence.go` — `AIRun` kolom yang sama + `IndicatorMapStatus`
- `app/ai_worker.go` — gerbang dipanggil sebelum run ditulis; audit mencatat fakta gerbang
- `adapters/postgres/persistence.go` — tulis/baca kolom baru
- `adapters/postgres/ai_results.go` — `SaveAISummary`/`GetAISummary` kolom baru
- `adapters/http/dto.go`, `adapters/http/handler.go`, `adapters/http/persistence.go` — DTO
