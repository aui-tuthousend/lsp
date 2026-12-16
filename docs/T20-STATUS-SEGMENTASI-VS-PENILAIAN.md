# T20 — Pemisahan Status Segmentasi dan Penilaian Rubrik

**Status:** selesai
**Dependensi:** T01 (kontrak penilaian), T17 (gerbang rubrik), T18 (hash batas)
**Repository:** LSP (`be/`) dan Alumada (`web/sidecar/`)

---

## 1. Masalah yang diselesaikan

Pengujian end-to-end T16 menemukan bahwa sidecar Alumada membalas **HTTP 422**
ketika rubrik masih draf atau indikator tidak punya `target`. Klien LSP
memperlakukan setiap status ≠ 200 sebagai kegagalan fatal:

```go
// sebelum T20
if res.StatusCode != http.StatusOK {
    return nil, fmt.Errorf("alumada status %d: %s", ...)
}
```

Akibatnya, job ditandai `FAILED` dan **seluruh pekerjaan yang sudah selesai ikut
hilang**:

- 19 gerakan hasil segmentasi,
- seluruh observasi indikator yang sudah terukur,
- hash batas kanonik (T18) yang sudah dihitung.

Kegagalan terjadi di **lapisan penilaian**, tetapi yang dihancurkan adalah
**lapisan analisis**. Dua hal yang berbeda diperlakukan sama.

### Akar masalah: tiga cacat terpisah

Audit menemukan bukan satu bug, melainkan tiga, dan hanya satu yang terlihat
dari gejala awal:

| # | Lokasi | Akar | Akibat |
|---|---|---|---|
| 1 | Alumada `assessment/criterion_evaluator.py` | `RubricRejected` untuk SATU indikator membatalkan seluruh evaluasi gerakan | nilai 15 indikator lain yang sah ikut hilang |
| 2 | LSP `adapters/alumada/client.go` | semua status ≠ 200 = gagal, body dibuang | segmentasi sukses dibuang bersama penolakan |
| 3 | LSP `domain.Job` | hanya `PENDING/PROCESSING/DONE/FAILED` | tidak ada cara menyatakan "analisis berhasil, penilaian tidak terbit" |

Cacat 1 adalah yang paling merusak dan paling tidak terlihat: bahkan bila
sidecar membalas 200, satu indikator cacat definisi menghapus nilai indikator
lain.

---

## 2. Klasifikasi status

Empat keadaan yang **harus** dibedakan, karena tindak lanjutnya berbeda:

| `assessment_status` | Arti | Tindak lanjut | Status job |
|---|---|---|---|
| `terbit` | engine menerbitkan skor | — | `DONE` |
| `ditolak` | engine **memutuskan** tidak menilai: rubrik draf, indikator tanpa `target`, coverage di bawah ambang | perbaiki rubrik | `DONE` |
| `gagal_teknis` | engine tidak bisa dijalankan, hasilnya rusak/tak terpetakan, atau jenis penolakan tak dikenal | periksa infrastruktur | `FAILED` |
| `tidak_diminta` | segmentasi off, engine tidak dipanggil | — | `DONE` |

**Mengapa `ditolak` bukan `FAILED`:** `FAILED` menyatakan tidak ada hasil yang
bisa dipakai. Pada penolakan rubrik, ada 19 gerakan dan puluhan indikator yang
sah diperiksa asesor. Menandainya `FAILED` membuang pekerjaan yang selesai
sekaligus menyembunyikan observasi yang valid.

**Mengapa jenis tak dikenal = `gagal_teknis`:** menganggapnya `ditolak` akan
menyamarkan kerusakan sebagai keputusan rubrik. Arah kesalahan harus ke arah
yang terlihat, bukan yang tenang.

### Kesalahan klasifikasi yang nyata terjadi saat implementasi

Percobaan pertama mengklasifikasi berdasarkan `AssessmentError` saja:

```go
if res.AssessmentError == "" { return AssessmentTerbit }   // SALAH
```

Hasil uji nyata: job dengan rubrik draf tercatat **`terbit`**. Sebabnya engine
yang berjalan normal **tetap mengirim laporan sah** — `movements`, `summary`,
`coverage` — dengan `status=incomplete`, `ai_technical_score=null`, dan
`penolakan[]` berisi sebabnya. Blok `{"error":...}` hanya muncul ketika engine
berhenti lebih awal.

Klasifikasi akhir membaca **bentuk JSON**, bukan ada-tidaknya string galat:

1. Blok `{"error":{"kind":...}}` → `rubric_rejected`/`measurement_rejected`/
   `no_segments` = `ditolak`; selain itu = `gagal_teknis`.
2. Laporan sah → ada `ai_technical_score` **bukan null** = `terbit`, selain itu
   `ditolak`.

`ai_technical_score = 0` adalah nilai **sah** dan tetap `terbit`. Membacanya
sebagai penolakan akan menyembunyikan gerakan yang benar-benar buruk.

---

## 3. Perubahan di Alumada

### 3.1 `RubricRejected` per indikator tidak lagi membatalkan evaluasi

`evaluasi_gerakan` mengembalikan `(hasil, penolakan, bobot_tak_dinilai)`.
Indikator cacat definisi **tidak menghasilkan `IndicatorAssessment`**, alasannya
masuk laporan, dan indikator lain tetap dievaluasi.

`MeasurementRejected` **tetap** menghentikan: itu berarti lapisan pengukuran
mengirim data tidak konsisten (nilai tanpa observability, alasan kosong), dan
melanjutkannya akan menghasilkan angka dari data rusak.

### 3.2 Coverage tidak boleh naik karena indikator hilang

Indikator yang ditolak keluar dari daftar, sehingga **penyebut** coverage ikut
mengecil dan coverage **naik** — rubrik yang lebih cacat terlihat lebih lengkap.
Karena itu bobot indikator yang ditolak tetap masuk penyebut:

```python
def hitung_coverage(indicators, *, bobot_tak_dinilai=0.0):
    total = sum(i.bobot_rubrik for i in indicators) + bobot_tak_dinilai
    ...
```

Coverage yang naik karena data hilang adalah kebohongan yang menguntungkan, jadi
arah kesalahannya harus ke bawah.

### 3.3 Temuan yang tidak diperbaiki

`-rubrics` pada server Go Alumada tidak diteruskan ke `analyze.py`; engine selalu
membaca `implementation/03-rubric/rubrics/`. Artinya direktori rubrik alternatif
tidak berpengaruh pada jalur analisis. Batasan ini **sudah ada sebelum T20** dan
tidak diubah di sini karena berada di luar cakupan pemisahan status.

---

## 4. Perubahan di LSP

### 4.1 Migrasi `0010_status_penilaian.sql`

```sql
ALTER TABLE remote_assessment_jobs
    ADD COLUMN IF NOT EXISTS assessment_status varchar(20),
    ADD COLUMN IF NOT EXISTS assessment_error  text;
```

Dua kolom, bukan satu, karena menjawab dua pertanyaan berbeda: "keadaan sekarang"
dan "mengapa". Constraint menjaga `ditolak` **wajib** punya alasan — penolakan
tanpa sebab tidak bisa ditindaklanjuti dan akan terbaca sebagai kegagalan
misterius.

**Enum status job tidak ditambah nilai baru.** Menambah nilai akan memaksa
setiap pemanggil lama (UI, laporan, query) menanganinya; pemanggil yang lupa akan
memperlakukannya sebagai status tak dikenal. `DONE` + `assessment_status=ditolak`
sudah cukup ekspresif.

### 4.2 Klien tidak membuang segmentasi pada status non-200

Body 422 **diperiksa lebih dulu**. Bila memuat blok `segmentation` dengan
sekurangnya satu gerakan, hasilnya diselamatkan dan `AssessmentError` diisi
alasan penolakan. Bila tidak, galat diteruskan seperti biasa.

Tiga kasus yang tetap gagal, dan diuji:
- penolakan murni tanpa blok segmentasi,
- `segmentation.movements` kosong (menyelamatkannya akan menyimpan "job
  berhasil" berisi nol gerakan),
- 500 tanpa JSON yang bisa dibaca.

### 4.3 `simpanPotretPenilaian` tidak lagi menggagalkan job

Blok penilaian yang tidak bisa dipetakan dulu menghentikan penyimpanan. Alasannya
saat itu masuk akal: menandai job selesai tanpa potret berarti kehilangan hasil
yang sudah dihitung.

Alasan itu tidak lagi cukup, karena segmentasi yang sudah lolos
`ValidasiMovements` dan sudah di-hash **tidak ikut rusak** ketika blok penilaian
tidak terbaca. Kegagalannya dicatat `gagal_teknis` + audit, tidak ada satu baris
penilaian yang ditulis, dan segmentasi tetap disimpan.

### 4.4 DTO

`assessment_status` dan `assessment_error` diekspos di `JobDTO`, terpisah dari
`status` dan `error_message`. Klien tidak perlu menebak dari teks galat.

---

## 5. Yang **tidak** berubah (tanpa regresi)

- **T01:** tidak ada skor rubrik tanpa rubrik dan pemetaan yang sah.
  `coverage=0.25` pada job draf, skor `null`, dan nol baris dengan
  `technical_score` terisi.
- **T17:** `assessment_status` **tidak** menyatakan status rubrik LSP. Dua hal
  itu tetap di `rubric_status` (engine) dan `lsp_rubric_status` (LSP), di baris
  terpisah.
- **T18:** hash batas kanonik tetap dihitung dari `result.Movements` dan tetap
  wajib — kegagalan kanonisasi **masih** kegagalan simpan, karena tanpa hash run
  tidak bisa diaudit.
- Hasil AI tetap tidak menimpa penilaian asesor; penyimpanan tidak memanggil
  `ScoreMovement`.
- `status = FAILED` **masih** dipakai untuk kegagalan analisis nyata.

---

## 6. Bukti

### 6.1 Jalur produksi (bukan hanya uji unit)

Unggah → `POST /jobs` → worker kontainer → sidecar Alumada → Postgres → API:

| Job | Rubrik | `status` | `assessment_status` | Gerakan | `ai_technical_score` | `coverage` |
|---|---|---|---|---|---|---|
| `UofsijYD9E2PmzeobMeTno` | seri2 (draf, 8 indikator tanpa target) | `DONE` | `ditolak` | **19** | `null` | 0.25 |
| `ViKjwJbsdLd52ub57wVycy` | seri2 | `DONE` | `ditolak` | **19** | `null` | 0.25 |
| `6j26y9SEQKEB9LaJdzBQ4Q` | seri4 | `DONE` | `ditolak` | **19** | `null` | 0 |

Alasan penolakan terbaca apa adanya:

```
indikator 'rotasi_torso': arah 'dua_arah' wajib punya 'target' di rubrik,
tetapi field itu tidak ada. Engine tidak mengisi target default.
```

Sebelum T20, job-job ini `FAILED` tanpa gerakan, tanpa observasi, tanpa alasan.

### 6.2 Uji

```
be/  go build                        OK
     go vet                          OK
     go test ./...                   7 paket ok
     go test -tags integration ./... 8 paket ok (92 s, termasuk e2e nyata)
     gofmt -l .                      kosong

alumada  assessment/tests/test_assessment.py  58 lulus, 0 gagal
```

Uji baru:

| Berkas | Isi |
|---|---|
| `app/status_penilaian_test.go` | 9 tabel kasus klasifikasi: laporan tanpa skor, skor 0 tetap terbit, jenis tak dikenal = gagal_teknis |
| `adapters/alumada/t20_tolak_test.go` | 422 + segmentasi diselamatkan; 3 kasus yang tetap gagal |
| `t20_status_penilaian_test.go` | integrasi Postgres: rubrik draf → DONE + gerakan tersimpan + nol skor; analyzer mati → FAILED + gagal_teknis |

### 6.3 Cacat pra-T20 yang ditemukan saat verifikasi

`TestProcessClaimedJobEndToEnd` memakai object key `test/video.mp4` yang tidak
lolos `ValidasiObjectKey`. Uji itu sudah rusak sejak `47618fa` dan tidak pernah
mencapai bagian yang diuji. Diperbaiki agar memakai key yang sah; kini suite
integrasi benar-benar berjalan.

---

## 7. Sisa pekerjaan

1. **Pemetaan indikator AI ↔ kriteria LSP** menunggu T19. Irisan kosakata
   21 indikator Alumada vs 7 kriteria LSP adalah **0**, sehingga `ditolak`
   karena coverage akan terus muncul sampai pemetaan ada.
2. **Rubrik repo Alumada semuanya `draf`** dan 7–10 indikator per seri belum
   punya `target`. Selama itu belum diperbaiki atau disahkan, `ditolak` adalah
   jawaban yang benar.
3. **`-rubrics` tidak diteruskan ke `analyze.py`** (lihat §3.3) — membatasi
   pengujian rubrik alternatif.
