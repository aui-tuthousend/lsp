# T16 — UI Hasil Analisis AI pada Asesmen Jarak Jauh

**Status:** selesai
**Branch:** `Feat/Ai-Interface`
**Dependensi:** T01, T04, T05, T13, T17, T18
**Terkait:** T19 (penyelarasan kontrak indikator — belum dikerjakan)

## 1. Masalah yang diselesaikan

Endpoint `GET /asesmen-jarak-jauh/jobs/{job_id}/hasil-ai` sudah tersedia dan teruji
sejak T01/T05, tetapi tidak punya pemanggil di frontend. Akibatnya hasil analisis
Alumada — 21 indikator teknis per gerakan — tidak pernah terlihat oleh asesor
maupun asesi, padahal datanya sudah tersimpan lengkap dengan hash batas dan
provenance model.

Yang membuat ini bukan sekadar "menambah tabel": ada **tiga lapisan informasi
yang mirip tetapi berbeda**, dan UI yang salah menyatukannya akan menghasilkan
klaim yang tidak sah.

| Lapisan | Sumber | Contoh nilai | Bukan |
|---|---|---|---|
| Hasil pengukuran AI | Engine Alumada | `skor_0_1`, `observability`, `nilai` | bukan nilai rubrik LSP |
| Validasi asesor | Aksi manusia via `PUT /movements/{idx}/score` | `technical_score`, `boundary_source=VERIFIED` | bukan hasil AI |
| Keputusan akhir | Rubrik LSP + asesor | kelulusan | bukan `ai_technical_score` |

Selain itu ada dua status rubrik dari dua sistem berbeda (`rubric_status` milik
engine, `lsp_rubric_status` milik DB LSP) yang mudah tergabung menjadi satu label
"status rubrik" — dan penggabungan itu mengubah arti.

## 2. Ruang lingkup

### Berkas baru

| Berkas | Isi |
|---|---|
| `fe/src/lib/hasil-ai.ts` (352 baris) | Aturan tampilan murni: format null, label status, pengelompokan seri, metadata batas |
| `fe/src/components/asesmen-jarak-jauh/hasil-ai-ringkasan.tsx` | Ringkasan job: status, coverage, dua status rubrik, pemetaan |
| `fe/src/components/asesmen-jarak-jauh/hasil-ai-indikator.tsx` | Hasil per seri → gerakan → indikator |
| `fe/src/components/asesmen-jarak-jauh/hasil-ai-integritas.tsx` | `batas_sha256`, versi kanonik, sumber, status PROPOSED/VERIFIED |
| `fe/src/components/asesmen-jarak-jauh/hasil-ai-panel.tsx` | Panel komposit + pengelolaan bukti video |
| `fe/src/lib/hasil-ai.test.ts` (25 uji) | Aturan format & turunan |
| `fe/src/components/asesmen-jarak-jauh/hasil-ai-panel.test.tsx` (23 uji) | Perilaku komponen dengan fixture sintetis |
| `fe/src/components/asesmen-jarak-jauh/kontrak-nyata.test.tsx` (9 uji) | Kontrak terhadap respons API sungguhan |
| `fe/src/components/asesmen-jarak-jauh/job-nyata.test.tsx` (9 uji) | Job yang benar-benar diproses worker |
| `fe/src/components/asesmen-jarak-jauh/__fixtures__/hasil-ai-nyata.json` | Respons `/hasil-ai` apa adanya |
| `fe/src/components/asesmen-jarak-jauh/__fixtures__/hasil-ai-nyata-penuh.json` | Respons job hasil worker penuh |
| `fe/vitest.config.ts`, `fe/src/test/setup.ts` | Konfigurasi uji komponen (jsdom) |

### Berkas diubah

| Berkas | Perubahan |
|---|---|
| `fe/src/lib/asesmen-jarak-jauh.ts` | Tipe `AIIndicator`/`AIMovement`/`AISummary`/`HasilAI`/`AIRunSnapshot`/`JobRiwayat`; `getHasilAI`, `getRiwayat` |
| `fe/src/routes/asesor/asesmen-jarak-jauh/$jobId.tsx` | Tab "Hasil Analisis AI" + `JobGagal` yang membedakan 403/401/404 |
| `fe/src/routes/asesi/asesmen-jarak-jauh/$jobId.tsx` | Tab hasil AI baca-saja |
| `fe/src/routes/{asesor,asesi}/asesmen-jarak-jauh/-hooks.ts` | `useHasilAI`, `useRiwayat`; query key memuat ID pengguna |
| `fe/src/lib/upload.ts` | `UploadPurpose` + `signature_file` (regresi dari resolusi konflik DTO) |
| `be/.../adapters/postgres/persistence.go` | **Perbaikan bug**: placeholder `::jsonb` tidak sejajar kolom |
| `fe/package.json` | Skrip `test`, `test:watch`; dependensi vitest/jsdom/testing-library |

## 3. Aturan yang ditegakkan UI

### 3.1 `null` tidak pernah menjadi `0`

`nilai`, `skor_0_1`, dan `ai_technical_score` bertipe `number | null` dan selalu
hadir sebagai key. Nol adalah nilai yang sah (indikator jauh di luar toleransi);
`null` berarti tidak terukur atau tidak diterbitkan. Untuk indikator seperti
`tinggi_loncatan`, menampilkan 0 akan berarti "tidak melompat sama sekali" —
kesimpulan yang tidak didukung data.

Ditegakkan di `fmtUkur`, `fmtSkor01`, `fmtSkorTeknis` dan diuji eksplisit
(`fmtSkor01(0) !== fmtSkor01(null)`).

### 3.2 Dua status rubrik tidak digabung

```
Rubrik engine (Alumada)     disahkan          ← klaim engine atas rubriknya
Rubrik LSP                  disahkan          ← fakta DB LSP
                            rb04s4g4...004    ← identitas rubrik LSP
```

`lsp_rubric_status` NULL ditampilkan "tidak diketahui", **bukan** "draf":
menampilkan draf akan menuduh rubrik belum disahkan padahal LSP tidak tahu.

Bila status terisi tetapi `lsp_rubric_id` NULL (kondisi nyata pada job worker,
lihat §6), UI menyatakan bahwa status tanpa identitas tidak dapat diverifikasi —
bukan diam.

### 3.3 Pemetaan indikator tidak disimpulkan

`indicator_map_status = belum_dipetakan` ditampilkan apa adanya disertai alasan
dari backend. Tidak ada indikator yang dikonversi menjadi kriteria rubrik LSP
berdasarkan kemiripan nama — itu ruang lingkup T19 yang harus divalidasi
instruktur. Kosakata indikator engine ditampilkan eksplisit sebagai daftar ID
supaya perbedaannya terlihat, bukan tersembunyi.

### 3.4 PROPOSED dan VERIFIED dibedakan tegas

`batas usulan` vs `batas terverifikasi` — hanya `VERIFIED` yang menyatakan batas
sudah diperiksa manusia. Jumlah keduanya dilaporkan terpisah. UI tidak pernah
menaikkan status.

### 3.5 Hash adalah metadata audit, bukan cap kebenaran

`batas_sha256` ditampilkan dengan fungsi salin dan kalimat eksplisit:

> SHA-256 ini membuktikan identitas data batas yang dipakai analisis, bukan bahwa
> batas tersebut benar atau sudah diverifikasi.

Tanpa kalimat itu, hash akan terbaca sebagai "sudah diverifikasi".

## 4. Bukti video

Rentang bukti diambil dari data, tidak dikarang:

1. `indicator.timestamp_start`/`timestamp_end` → `sumber: 'dilaporkan'`
2. `indicator.frame_start`/`frame_end` ÷ fps → `sumber: 'konversi-frame'`
3. `movement.start_s`/`end_s` → `sumber: 'dilaporkan'`
4. `movement.start_frame`/`end_frame` ÷ fps → `sumber: 'konversi-frame'`

Bila tidak ada detik dan fps tidak diketahui, tombol bukti **tidak ditampilkan**
dan UI menyatakan mengapa. Asal rentang ditampilkan ke pengguna
("dilaporkan engine" vs "dikonversi dari nomor frame") karena keduanya punya
ketelitian berbeda.

`clip_ref` ditampilkan sebagai identitas klip bila ada; UI tidak menyusun URL
klip sendiri.

## 5. Pemisahan tiga lapisan

Tab terpisah pada halaman asesor:

- **Verifikasi & Penilaian Asesor** — kontrol tulis: verifikasi batas, skor
  indikator rubrik. Memakai endpoint yang sudah ada.
- **Hasil Analisis AI** — baca-saja. Tidak ada tombol verifikasi atau penilaian
  di dalamnya, supaya tidak ada dua jalur penulisan yang bisa menyimpang.

Panel hasil AI menyatakan sendiri bahwa `ai_technical_score` adalah ringkasan
mesin dan keputusan akhir milik asesor.

## 6. Temuan saat verifikasi end-to-end

Verifikasi dilakukan dengan job sungguhan: unggah presign → `POST /jobs` →
worker kontainer → sidecar Alumada → simpan potret. Empat temuan nyata muncul
yang tidak terlihat dari uji unit.

### 6.1 Bug penyimpanan: placeholder `::jsonb` tidak sejajar (diperbaiki)

```
ERROR: column "fps_used" is of type real but expression is of type jsonb
```

`INSERT remote_assessment_ai_runs` memakai `$22::jsonb` dan `$26::jsonb`, tetapi
T18 menambah tiga kolom sehingga posisi bergeser: yang di-cast jsonb adalah
`batas_sumber` (text) dan `ai_confidence` (real).

Perbaikan di `adapters/postgres/persistence.go`:

```sql
-- sebelum
$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24,$25,$26::jsonb,$27
-- sesudah
$17,$18,$19,$20::jsonb,$21,$22,$23,$24::jsonb,$25::jsonb,$26,$27
```

**Uji unit tidak menangkap ini karena jumlah kolom dan placeholder tetap
konsisten; hanya tipe yang salah.** Bug ini hanya muncul saat potret benar-benar
ditulis ke Postgres nyata dengan `batas_kanonik` terisi.

### 6.2 Rubrik repo masih `draf` → seluruh job FAILED

Sidecar menolak `assessment_mode=technical_quality` dengan HTTP 422 bila rubrik
`seriN.json` berstatus `draf`. Karena `Analyze` memperlakukan status ≠ 200 sebagai
galat, **job menjadi FAILED seluruhnya — termasuk segmentasi yang sudah berhasil**.

Ini perilaku yang perlu diputuskan (bukan diubah diam-diam dalam T16): penolakan
rubrik seharusnya menghasilkan segmentasi tanpa penilaian, bukan kegagalan job.
Saat ini tercatat sebagai temuan, bukan diperbaiki, karena mengubahnya berarti
mengubah kontrak T01.

### 6.3 Rubrik `seri4` tidak lengkap

Indikator ber-`arah: dua_arah` tidak punya field `target`, sehingga engine menolak:

> indikator 'tinggi_loncatan': arah 'dua_arah' wajib punya 'target' di rubrik,
> tetapi field itu tidak ada. Engine tidak mengisi target default: menebak target
> berarti memberi skor dari angka yang tidak pernah ditetapkan instruktur.

Penolakan ini **benar**. Untuk verifikasi UI, target ditambahkan sementara pada
salinan rubrik di `/tmp` dan rubrik repo dikembalikan persis ke versi asli
(sha256 `f0b5940f…` diverifikasi identik). Nilai target itu **tidak** mewakili
standar penilaian — hanya membuktikan jalur teknis dapat berjalan.

### 6.4 Job tanpa hash ≠ job tanpa hasil

Data lama menunjukkan pemisahan yang membingungkan: job dengan `batas_sha256`
tidak punya ringkasan AI, dan sebaliknya. Sebabnya worker image masih dari
2026-12-10 (sebelum T05/T17/T18), sehingga jalur penyimpanan potret belum ada.
Setelah `docker compose build worker`, job baru menyimpan keduanya.

**Pelajaran operasional:** memverifikasi "hasil AI" dari job lama tidak
membuktikan apa pun bila worker yang memprosesnya lebih tua dari kode yang diuji.

## 7. Verifikasi

### Uji frontend

```
npx vitest run
 ✓ src/lib/hasil-ai.test.ts                       (25)
 ✓ .../kontrak-nyata.test.tsx                      (9)
 ✓ .../job-nyata.test.tsx                          (9)
 ✓ .../hasil-ai-panel.test.tsx                    (23)
Test Files  4 passed (4)
     Tests  66 passed (66)
```

`kontrak-nyata.test.tsx` memakai respons API **apa adanya** sebagai fixture; ia
menangkap nilai yang tidak terduga seperti `rubric_status = "disahkan_instruktur"`
dan float32 (`0.44999998807907104`).

`job-nyata.test.tsx` memakai job `9xWmej5Wyg4rSzxa9qdpDi` yang benar-benar
diproses worker (19 segmen gerakan, 16 indikator, 12 unobservable, 4 terukur).

### Uji backend

```
go build ./...                      OK
go vet ./...                         OK
go vet -tags integration ./...        OK
go test ./...                        7 paket ok
go test -tags integration ./...      8 paket ok
gofmt -l .                            kosong
```

### Verifikasi di browser (API hidup, :8090)

| Skenario | Hasil |
|---|---|
| Asesor penugasan membuka tab hasil AI | ringkasan, 4 gerakan, 9 indikator tampil |
| `batas_sha256` | `3e28532d…f546e5` tampil + versi kanonik 1 + sumber `propose` |
| Status batas | `0 terverifikasi, 4 usulan` |
| `ai_technical_score` null | "belum tersedia" + 3 catatan penolakan |
| Asesi pemilik job | 200, tab tampil baca-saja |
| Asesi lain | 403 → "Job tidak ditemukan" (data tidak ada bagi dia) |
| Asesor bukan penugasan | 403 → "Tidak berwenang melihat job ini" |
| `GET /hasil-ai` asesi lain (curl) | 403 |
| `GET /hasil-ai` asesor bukan penugasan | 403 |

Otorisasi ditegakkan backend (`scopeFor`); frontend meneruskan status apa adanya
dan tidak menggantikan pembatasan backend dengan logika sendiri.

## 8. Catatan implementasi

**`vitest.config.ts` terpisah dari `vite.config.ts`.** `vite.config.ts` memuat
plugin Cloudflare Workers dan TanStack Start yang mengubah environment untuk SSR
dan gagal di jsdom. Konfigurasi uji hanya memakai alias path dan transformasi JSX.

**Query key memuat ID pengguna.** `rajKeys.hasilAI(jobId, userId)`. Tanpa ini,
satu instance browser yang berganti akun dapat menampilkan data cache akun
sebelumnya. Cache lintas-pengguna bukan hanya soal tampilan: ia menampilkan data
yang tidak berhak dilihat.

**`staleTime: Infinity` untuk hasil AI.** Potret AI bersifat tetap sekali ditulis
(trigger `trg_raa_ai_runs_tetap` menolak DELETE). Tidak ada polling.

**`riwayat` dimuat terpisah dari `hasil-ai`.** `batas_sha256` hanya ada di
`/riwayat`; kegagalan memuatnya (`retry: false`) tidak boleh menggagalkan
tampilan hasil AI.

**Regresi `UploadPurpose` diperbaiki.** Resolusi konflik `uploads/.../dto.go`
menambahkan `signature_file` di backend tetapi union TypeScript tertinggal,
menyebabkan dua galat `tsc` di `profil/-hooks.ts`. Ditambahkan sehingga
`npx tsc --noEmit` bersih.

## 9. Yang tidak dikerjakan

Sesuai batasan T16, UI **tidak**:

- Menentukan pemetaan 21 indikator AI ke 7 kriteria LSP (T19).
- Menetapkan bobot atau ambang kelulusan.
- Mengubah hasil pengukuran AI.
- Menetapkan keputusan akhir kompetensi.
- Mengubah `PROPOSED` menjadi `VERIFIED`.
- Mengubah atau mengesahkan rubrik LSP.

Pemetaan indikator–kriteria tetap terhalang: irisan kosakata 21 indikator Alumada
dengan 7 kriteria LSP adalah **0** (T17). Selama itu, `indicator_map_status`
tetap `belum_dipetakan` dan tidak ada skor kriteria LSP yang diterbitkan dari
hasil AI.
