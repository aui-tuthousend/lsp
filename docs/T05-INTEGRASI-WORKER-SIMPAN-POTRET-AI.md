# T05 — Integrasi Worker dengan SimpanPotretAI

Status: **selesai, terverifikasi terhadap Postgres nyata dan API berjalan**.

T01 membangun engine penilaian. T04 membangun tempat penyimpanannya. Tidak ada
yang menghubungkan keduanya: potret hasil AI hanya pernah ditulis dari uji.
Dokumen ini mencatat sambungan itu — di mana pemanggilannya, apa yang ditegakkan
di jalurnya, dan bukti bahwa ia bekerja pada data nyata.

## Masalah yang diselesaikan

Worker memproses video dalam tiga langkah yang sudah ada: unduh objek, kirim ke
engine, simpan gerakan. Hasil penilaian AI tidak pernah sampai ke DB karena
tidak ada pemanggil. Akibatnya `GET .../hasil-ai` selalu kosong pada job yang
diproses sungguhan, dan tabel hasil AI hanya berisi baris dari uji.

Empat keputusan yang harus dibuat sebelum menulis kode, dan alasannya:

**1. Engine dijalankan di proses Alumada, bukan di LSP.**
Engine butuh baris pose: satu baris per frame, ±100 kolom, 33 landmark. Baris
itu hanya ada di memori proses yang mengekstraknya. LSP tidak punya torch atau
MediaPipe, dan mengirim ±879 baris × 100 kolom per job lewat HTTP berarti
memindahkan pekerjaan, bukan menghematnya. Jadi `analyze.py` mendapat flag
`--assessment` dan menjalankan engine setelah pose diekstrak, lalu mengirim
**hasilnya** (`laporan_lsp`), bukan baris pose-nya.

**2. Penolakan engine bukan kegagalan job.**
Bentuk keluaran engine membedakan dua hal: tidak ada blok `assessment` sama
sekali (penilaian tidak diminta) versus blok berisi `{"error": {...}}` (diminta,
engine menolak). Yang kedua adalah temuan, bukan kerusakan — rubrik masih draf,
`definisi_ukur` kosong, segmen tidak bisa dipetakan ke gerakan rubrik. Job tetap
selesai karena klasifikasi sudah sah; penolakan dicatat di audit dengan alasannya.

**3. Idempotensi lewat isi, bukan penanda.**
Worker memang diproses ulang: proses bisa mati setelah menulis gerakan tetapi
sebelum menandai DONE, lalu job diklaim lagi. Penanda "sudah pernah jalan" di
tabel job akan hilang bersama transaksi yang gagal. Yang dipakai adalah
perbandingan isi — `movements_sha256`, `source_sha256`, dan `engine_version`.
Isi sama: tidak ada tulisan baru. Isi berbeda: run baru dengan `run_seq`
berikutnya, karena run lama adalah bukti dan trigger DB menolak UPDATE.

**4. Penyimpanan harus atomik.**
Kegagalan di tengah tidak boleh meninggalkan run tanpa hasil AI. Ini bukan
kehati-hatian teoretis — uji integrasi pertama membuktikannya: run `seq 3`
tersimpan dengan 3 baris bukti dan **0** baris hasil, karena enum
`boundary_source` ditolak DB setelah run dan bukti masuk. Perbaikannya: pintu
masuk worker membuka transaksinya sendiri.

## Alur

```
worker (LSP Go)
  └─ ProcessClaimedJob
       ├─ analyzer.Analyze(AssessmentMode="technical_quality")
       │    └─ Alumada POST /api/v1/jobs  (multipart, assessment_mode)
       │         └─ analyze.py --assessment --declared-series seri4
       │              ├─ ekstrak pose (sudah ada)
       │              ├─ segmentasi (sudah ada)
       │              └─ engine penilaian → blok `assessment`
       ├─ InsertMovements, UpdateJobResult
       ├─ simpanPotretPenilaian            ← T05
       │    ├─ tolak bila blok {"error": …}  → audit, job tetap selesai
       │    ├─ PetakanAssessment             → AIMovement/AISummary/AIEvidence
       │    ├─ idempotensi (isi sama? berhenti)
       │    ├─ SaveAIRun  → remote_assessment_ai_runs
       │    ├─ SaveEvidence → remote_assessment_ai_evidence
       │    ├─ SaveAIResult → remote_assessment_ai_results + _ai_indicators
       │    └─ SaveAISummary
       └─ SetJobVideoHash, UpdateJobStatus(DONE)
```

`SimpanPotretAI` **tidak** memanggil `ScoreMovement` dan tidak menulis kolom
milik asesor. Itu bukan sekadar konvensi: `SimpanHasilAI` punya uji yang gagal
bila `ScoreMovement` tersentuh, dan uji integrasi membandingkan
`technical_score`/`scored_by` baris demi baris sebelum dan sesudah.

## Yang ditegakkan di jalur ini

| Aturan | Di mana | Akibat bila dilanggar |
|---|---|---|
| Gerakan tanpa `movement_id` ditolak | `PetakanAssessment` | gerbang rubrik tidak bisa memeriksa apa pun |
| `keputusan_akhir=true` ditolak | `PetakanAssessment` | klien bisa menyimpulkan kelulusan dari skor AI |
| Unobservable = nilai NULL + alasan | `PetakanAssessment`, `ValidasiAIIndicator`, CHECK DB | alasan generik ditolak kontrak |
| Terukur wajib punya nilai **dan** `skor_0_1` | CHECK `ck_raa_ai_indicators_observed` | baris ditolak DB |
| Skor hanya pada batas VERIFIED | `ValidasiAIMovement` | skor dari batas tebakan (F1@14f 0,263) |
| Coverage di bawah ambang tidak menghasilkan skor | engine + `ValidasiAIMovement` | `ai_score` NULL, `summary.status=incomplete` |
| Bukti wajib ber-frame dan ber-`clip_ref` | `simpanPotretPenilaian` sebelum menulis | bukti yang tidak bisa dipotong dari video |
| Rubrik draf tidak menghasilkan skor | engine (menolak), LSP (tidak menyimpan run) | diterima sebagai `error`, bukan run kosong |

## Pemetaan yang tidak boleh diasumsikan

Tiga hal yang tampak jelas tetapi salah bila ditebak, dan masing-masing
ditemukan lewat uji nyata:

**`movement_id` pada blok segmentasi adalah nomor urut segmen, bukan id
gerakan rubrik.** Detektor menghasilkan 20 segmen untuk rubrik berisi 4
gerakan. Memakai nilai itu apa adanya membuat engine menolak dengan "gerakan 5
tidak ada di rubrik seri4". Id gerakan yang benar ada di label `sN_gM`.

**Prefix seri berbeda.** Label model memakai `s4`, rubrik memakai `seri4`.
Membandingkan keduanya secara literal mengecualikan **semua** segmen — terbukti
saat uji, engine melaporkan `dikecualikan: 0` padahal tidak ada yang dinilai.
Normalisasi dilakukan di `_urai_label`.

**`boundary_source` beda huruf.** Engine mengirim `proposed`/`verified`; domain
dan enum DB memakai `PROPOSED`/`VERIFIED`. Diterjemahkan di satu tempat
(`boundarySourceDari`) yang **menolak** nilai tak dikenal — menganggapnya
PROPOSED diam-diam akan menyamarkan kesalahan pemetaan sebagai keadaan data.

**Satu gerakan bisa muncul beberapa kali.** Engine menolak `movement_id`
duplikat, dan itu benar: satu gerakan = satu rentang. Segmen terpanjang per
gerakan dipakai; sisanya dicatat di `dikecualikan` supaya tidak hilang diam-diam.

## Bukti eksekusi

**Unit** — `go test ./...` (LSP), `go test ./...` (Alumada backend):

```
ok  lsp/internal/features/asesmenjarakjauh/domain   (9 uji pemetaan)
ok  lsp/internal/features/asesmenjarakjauh/app      (9 uji jalur worker)
ok  github.com/FarhanRzl/alumada-web/internal/api
ok  github.com/FarhanRzl/alumada-web/internal/infer
```

**Integrasi Postgres nyata** — `TEST_POSTGRES_DSN=… TEST_JOB_ID=5H9csuVBroWuqhLTQBHGWx`:

```
=== RUN   TestWorkerSimpanPotretAI
    run AI sebelum uji: 3
    run tersimpan: id=ngQF3Nmr84y5LupSn7Nbko seq=4 engine=t01.1-uji-261216-023332.732018
    bukti tersimpan: 1 baris
--- PASS: TestWorkerSimpanPotretAI (0.03s)
```

Yang dibuktikan uji ini, bukan sekadar "tidak error":

- satu run baru tertulis, dan pemanggilan kedua dengan isi sama **tidak**
  menambah baris (`run AI = 3 sesudah simpan ulang`);
- `technical_score` dan `scored_by` setiap baris `remote_assessment_movements`
  **identik** sebelum dan sesudah — penilaian asesor tidak tersentuh;
- run dibaca kembali lewat **pool koneksi baru** (setara restart proses),
  lengkap dengan `engine_version`, `rubric_version`, dan `AIResult`;
- bukti tersimpan dan menunjuk `ai_run_id` yang benar;
- indikator `orientasi_tongkat` tersimpan dengan `nilai IS NULL` **dan**
  `alasan_unobservable` terisi.

**Engine, jalur penuh** — `analyze.py --assessment --declared-series seri4`
pada video sampel:

```
rubrik draf (asli repo):
  {"error":{"kind":"rubric_rejected","message":"rubrik seri4 berstatus draf …"}}

rubrik uji (disahkan sementara, di /tmp):
  summary: status=incomplete, ai_technical_score=null, coverage=0.0,
           coverage_minimum=0.65, penolakan=[…"technical_score tidak diterbitkan"]
  mv 1 s4_g1 cov 0.8 — indikator terukur
  mv 2 s4_g2 cov 0.0 — indikator unobservable + alasan
  keputusan_akhir=false
```

## Perubahan di sisi Alumada

Supaya blok penilaian bisa diminta, empat hal berubah di repo Alumada:

1. `analyze.py` — flag `--assessment`/`--declared-series`/`--rubrics`, fungsi
   `blok_penilaian`, dan `_urai_label`/`_id_gerakan`.
2. `assessment/measurement.py` — pesan alasan `definisi_ukur` kosong kini
   menyebut nama field dan panjangnya. Pesan lama ditolak oleh
   `periksa_alasan_unobservable` milik kontraknya sendiri: alasan yang tidak
   lolos syarat konkretnya sendiri adalah bug, karena instruktur membacanya dan
   tidak tahu apa yang harus diisi.
3. `internal/infer` — `JobResult.Assessment` (blok mentah) dan `--assessment`
   diteruskan saat `assessment_mode=technical_quality`.
4. `internal/api/server.go` — gerbang G5 lama menolak `technical_quality` dengan
   **422 "rubrik masih DRAF"** di handler, sebelum engine pernah dipanggil.
   Status rubrik adalah sifat rubrik, bukan sifat permintaan. Gerbang itu
   dihapus; penolakan rubrik kini datang dari engine dengan menyebut seri dan
   statusnya. Uji `TestJobTechnicalQualityDitolak422` diganti
   `TestJobTechnicalQualityDiteruskan`.

**Endpoint API, jalur penuh** — `GET /asesmen-jarak-jauh/jobs/{id}/hasil-ai`
pada API berjalan (`:8090`):

```
HTTP=200
keputusan_akhir: false
mv 0 s4_g4 score None cov 0.800 incomplete PROPOSED
    orientasi_tongkat | nilai None | skor01 None | unobservable | alasan terisi
    tinggi_loncatan   | nilai 0.45 | skor01 0.62 | needs_improvement
                      | frame 10..40 | clip clip-0-10-40.mp4
ringkasan_ai: status=incomplete, ai_technical_score=null, coverage=0.8,
              coverage_minimum=0.65, engine=t01.1-uji-…, keputusan_akhir=false
```

Otorisasi di endpoint yang sama (lima peran, satu job):

| Aktor | Peran | Status |
|---|---|---|
| pemilik job | asesi | **200** |
| asesi lain | asesi | **403** |
| asesor dengan penugasan | asesor | **200** |
| asesor tanpa penugasan | asesor | **403** |
| admin | admin | **200** |

## Dua bug yang hanya muncul saat diuji sungguhan

Keduanya ada di kode yang sudah lama ada, bukan di kode baru, dan keduanya
tidak akan tertangkap uji unit yang memakai data lengkap:

**1. `GET /hasil-ai` mengembalikan 500 untuk SEMUA job.**
`nullStr` menulis `nama`/`satuan` kosong sebagai NULL, tetapi pembaca memindai
kolom itu ke `string` biasa. Setiap indikator tanpa satuan — keadaan normal,
bukan kasus tepi — menggagalkan seluruh pembacaan. Perbaikannya: pindai lewat
pointer, lalu `derefPg`. Uji unit tidak menangkapnya karena selalu memakai
indikator dengan `satuan` terisi.

**2. Potret tersimpan tanpa hasil AI.**
Uji integrasi pertama menulis run `seq 3` dengan 3 baris bukti dan **0** baris
hasil, karena enum `boundary_source` ditolak DB setelah run dan bukti masuk.
Penyebabnya: pintu masuk worker tidak membuka transaksi, jadi tidak ada yang
dibatalkan. Ini persis kegagalan yang komentarnya sendiri klaim dicegah.
Perbaikannya: transaksi dibuka di pintu masuk.

Keduanya tercatat di sini karena dokumen ini juga mencatat apa yang sempat
salah — bukan hanya hasil akhirnya.

## Yang belum dikerjakan

1. **`batas_sha256` masih NULL.** Mode `manual` mengirim berkas batas, tetapi
   hash-nya tidak dihitung di jalur worker. Tanpa itu, dua run dengan batas
   berbeda tidak bisa dibedakan dari hash.
2. **`structural` generator tidak menyertakan hash batas** saat mode manual.
3. **UI belum menampilkan hasil-ai.** Endpoint siap dan teruji; belum ada
   komponen yang membacanya.
4. **`dikecualikan` tidak disimpan ke DB**, hanya ada di `AIResult` mentah.
   Gerakan yang tidak dinilai karena serinya berbeda tidak muncul sebagai baris
   tersendiri; pembaca harus membuka JSON potret untuk melihatnya.
5. **Rubrik masih `draf` di repo.** Seluruh jalur teruji dengan rubrik
   sementara di `/tmp`; pengesahan sebenarnya milik instruktur, bukan skrip uji.
