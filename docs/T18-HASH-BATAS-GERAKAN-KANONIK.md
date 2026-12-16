# T18 — Hash SHA-256 atas Batas Gerakan Kanonik

**Status:** selesai
**Dependensi:** T04 (persistensi), T05 (worker), T17 (gerbang rubrik)
**Terkait:** T01 (assessment engine)

---

## 1. Masalah yang diselesaikan

Kolom `batas_sha256` ada sejak migrasi T04, tetapi tidak pernah diisi. Temuan
sebelum T18:

- `SimpanPotretAICommand.BatasSHA256` hanya meneruskan nilai yang diterima.
- Worker menerima `batasBytes` (isi CSV) tetapi tidak pernah menghitung hash.
- Mode manual selalu menghasilkan `batas_sha256 = NULL`.

Akibatnya sistem tidak dapat menjawab pertanyaan dasar audit: **hasil AI ini
dihasilkan dari batas gerakan yang mana?**

### Mengapa hash CSV mentah bukan jawaban

Jalur data menunjukkan CSV bukan representasi batas yang dipakai analisis:

1. CSV memakai **detik** (`mulai_s`, `selesai_s`); engine bekerja dengan
   **frame** (`int(round(detik × fps))`, dijepit ke `[0, n_frames]`).
2. Segmen dengan `e <= s` dibuang.
3. Segmen diurutkan ulang menurut `start` — urutan CSV tidak dipertahankan.
4. `n_frames` berasal dari video, bukan dari CSV.

Konsekuensinya dua arah, dan keduanya nyata:

- **Dua CSV berbeda** dapat menghasilkan batas efektif yang **sama** (beda
  penulisan desimal yang membulat ke frame yang sama).
- **Satu CSV yang sama** pada video ber-FPS berbeda menghasilkan batas efektif
  yang **berbeda**.

Hash atas CSV mentah akan salah pada kedua kasus. Karena itu T18 meng-hash
**batas efektif**: frame dan label yang benar-benar dipakai engine.

---

## 2. Representasi kanonik

### 2.1 Struktur

```
{
  "version": 1,
  "unit": "gerakan",
  "movements": [
    {
      "idx": 0,
      "movement_id": "s4_g1",
      "start_frame": 0,
      "end_frame": 18,
      "boundary_source": "PROPOSED"
    }
  ]
}
```

### 2.2 Field yang disertakan

| Field | Alasan disertakan |
|---|---|
| `idx` | Posisi dalam urutan analisis. Dirujuk bukti, skor, dan riwayat asesor — menukar dua gerakan mengubah arti seluruh sistem. |
| `movement_id` | Label gerakan (`sN_gM`). Identitas yang stabil antar-run, berbeda dengan nomor urut analyzer. |
| `start_frame` / `end_frame` | Batas yang BENAR-BENAR dipakai engine. |
| `boundary_source` | `PROPOSED` dan `VERIFIED` adalah dua klaim berbeda atas batas yang sama; hanya `VERIFIED` yang boleh berskor. Menyamakan hash-nya membuat keduanya tak terbedakan di audit. |

### 2.3 Field yang SENGAJA dikecualikan

| Field | Alasan dikecualikan |
|---|---|
| `observability`, `edge_margin_f`, `confidence` | Hasil pengukuran **atas** batas, bukan batasnya. Dua run dengan batas sama tetapi model berbeda tetap memakai batas yang sama; hash berbeda akan menyiratkan sebaliknya. |
| `start_s` / `end_s` | Detik adalah turunan frame/fps. Menyimpannya membuat hash berubah hanya karena FPS dilaporkan berbeda. |
| `kind` | Diturunkan dari label; sudah terwakili oleh `movement_id`. |

### 2.4 Aturan kanonisasi

1. **Encoding** — UTF-8 tanpa BOM.
2. **Format** — JSON, field terurut menurut **deklarasi struct** (bukan map),
   sehingga urutan kunci tidak bergantung pada implementasi pustaka.
3. **Tanpa spasi** — bentuk padat (`json.Marshal`), tanpa pretty-print.
4. **Angka** — integer untuk `idx` dan frame. Tidak ada float di dokumen, jadi
   tidak ada masalah repr `0.1` vs `0.30000000000000004`.
5. **String** — escape JSON standar; UTF-8 dipertahankan apa adanya (bukan
   di-escape ke `\u`).
6. **Urutan** — `movements` naik menurut `idx`, **sesuai urutan analisis**.
   Tidak diurutkan ulang menurut frame.
7. **Tanpa null** — semua field selalu ada dan bertipe tegas.
8. **Tanpa newline** di akhir.

### 2.5 Contoh byte kanonik

Input: satu gerakan `s1_g1`, frame 0..30, verified.

```
{"version":1,"unit":"gerakan","movements":[{"idx":0,"movement_id":"s1_g1","start_frame":0,"end_frame":30,"boundary_source":"VERIFIED"}]}
```

SHA-256:

```
659fbd504ae09606ef9932ab8846da4c82cde58639bd0a9edc9844f3d7a9fa7d
```

Nilai ini dikunci oleh `TestKanonHashDokumentasi` dan `TestKanonBytesDokumentasi`:
perubahan tak sengaja pada aturan kanonisasi gagal di uji, bukan diam-diam
mengubah semua hash historis.

### 2.6 Versi kanonik

`KanonBatasVersion = 1`. Bila aturan berubah, konstanta **wajib** naik:
hash dari versi berbeda tidak sebanding, dan tanpa penanda versi perubahan
format akan terbaca sebagai "batasnya berubah". Versi disimpan per-run
(`batas_kanonik_version`), dibaca dari dokumennya — bukan dari konstanta saat
membaca.

---

## 3. Implementasi

### 3.1 Berkas baru

| Berkas | Isi |
|---|---|
| `domain/batas_kanonik.go` | `KanonBatasDokumen`, `KanonBatas`, `BatasEfektif`, `Bytes`, `SHA256`, `BatasSHA256DariMovements`, sentinel `ErrBatasKosong` / `ErrBatasTidakSah`. |
| `app/batas_gate.go` | `PeriksaIdentitasBatas` — satu sumber aturan "hash wajib ada dan sah". |
| `migrations/11_asesmenjarakjauh/0009_batas_kanonik.sql` | Kolom `batas_kanonik`, `batas_kanonik_version`, `batas_sumber`; constraint pasangan hash↔dokumen dan enum sumber. |
| `domain/batas_kanonik_test.go` | Determinisme, kepekaan per-field, penolakan batas cacat, penguncian byte+hash. |
| `domain/batas_csv_equivalence_test.go` | Kesetaraan CSV→frame: setara⇒hash sama, beda frame⇒hash beda. |
| `app/batas_worker_test.go` | Gerbang identitas batas & sumber mode. |
| `app/batas_run_test.go` | Jalur simpan penuh: hash tersimpan, tanpa hash ditolak, hash palsu diabaikan. |
| `batas_kanonik_integration_test.go` | Postgres nyata: tersimpan, constraint, historis stabil, terbaca setelah koneksi baru. |
| `adapters/alumada/segmentasi_nyata_test.go` + `testdata/` | Fixture keluaran analyzer **nyata**, dibandingkan dengan hash Python independen. |

### 3.2 Titik integrasi

**`app/service.go` — `ProcessClaimedJob`.** Setelah `ValidasiMovements`:

```go
batasHash, batasDoc, err := domain.BatasSHA256DariMovements(result.Movements)
if err != nil { /* job FAILED, analisis tidak disimpan */ }
result.BatasSHA256 = &batasHash
result.BatasKanonikJSON = kanonJSON
```

Hash dihitung dari `result.Movements` — **objek yang sama** yang disimpan
sebagai gerakan. Tidak dari `batasBytes`: CSV masih melewati validasi dan
penormalan di analyzer.

**`app/ai_worker.go` — `simpanPotretPenilaian`.** Memanggil
`PeriksaIdentitasBatas` sebelum repo disentuh, lalu mengisi run:

```go
BatasSHA256:         res.BatasSHA256,          // hasil hitung LSP
BatasKanonik:        res.BatasKanonikJSON,
BatasKanonikVersion: kanonVersionOrNil(...),
BatasSumber:         batasSumberDari(job.SegmentationMode),
```

`batas_sumber` memetakan `manual`→`manual`, `propose`→`propose`, mode lain→NULL
(mode tanpa batas tidak diberi tebakan).

### 3.3 Mengapa dua kegagalan ini fatal, bukan peringatan

- **Kanonisasi gagal** ⇒ `BatasSHA256` nil ⇒ potret ditolak. Menyimpan gerakan
  tanpa identitas batas akan menghasilkan data yang *tampak* lengkap padahal
  tidak bisa ditelusuri.
- **Penyimpanan gagal** ⇒ transaksi tidak di-commit, tidak ada baris parsial.

Tidak ada jalur yang menyimpan snapshot dengan klaim integritas setengah.

---

## 4. Pengujian

### 4.1 Unit

```
go test ./internal/features/asesmenjarakjauh/...
ok  adapters/alumada   ok  adapters/http   ok  app   ok  domain
```

Cakupan yang relevan untuk T18:

| Uji | Klaim yang dibuktikan |
|---|---|
| `TestKanonDeterministik` | Data sama ⇒ byte & hash sama. |
| `TestKanonMengabaikanFieldTakBermakna` | `observability`/`edge_margin`/detik tidak mengubah hash. |
| `TestKanonPekaPadaFrameAwal` / `FrameAkhir` | Geser 1 frame ⇒ hash beda. |
| `TestKanonPekaPadaLabel` / `BoundarySource` | Label dan klaim batas ikut identitas. |
| `TestKanonPekaPadaUrutan` | Urutan tumpang tindih ditolak; label tertukar ⇒ hash beda. |
| `TestKanonMenolakBatasKosong` / `TidakSah` | Batas cacat DITOLAK, bukan dilewati. |
| `TestKanonBytesDokumentasi` / `HashDokumentasi` | Bentuk byte & hash terkunci. |
| `TestCSVSetaraMenghasilkanHashSama` | CSV beda teks, frame sama ⇒ hash sama. |
| `TestCSVBerbedaFrameMenghasilkanHashBerbeda` | Pergeseran 2 frame ⇒ hash beda. |
| `TestRunMenyimpanHashBatasDariKanosisasi` | Hash + dokumen sampai ke baris run. |
| `TestRunTanpaHashBatasDitolak` | Tidak ada baris run/gerakan/ringkasan/bukti tersisa. |
| `TestRunMenolakHashPalsuDariEngine` | Nilai dari payload tidak dipakai. |

### 4.2 Integrasi PostgreSQL

```
TEST_POSTGRES_DSN=... go test -tags integration ./internal/features/asesmenjarakjauh/
--- PASS: TestHashBatasTersimpanBersamaDokumen
--- PASS: TestConstraintMenolakHashTanpaDokumen
--- PASS: TestConstraintMenolakDokumenTanpaHash
--- PASS: TestConstraintMenolakHashKapital
--- PASS: TestHashHistorisTidakBerubah
--- PASS: TestHashTerbacaSetelahKoneksiBaru
--- PASS: TestModeManualDanProposeTersimpanTerpisah
--- PASS: TestBatasSumberNilaiAsingDitolak
--- PASS: TestHashUlangDariSeluruhRunNyata
```

`TestHashUlangDariSeluruhRunNyata` menghitung ulang hash **semua run yang punya
dokumen kanonik di DB** dan membandingkannya dengan hash tersimpan — pemeriksaan
integritas atas data nyata, bukan data uji.

Catatan: `remote_assessment_ai_runs` append-only (`trg_raa_ai_runs_tetap` menolak
UPDATE/DELETE). Uji karena itu berjalan di transaksi yang di-rollback; hanya uji
keterbacaan-setelah-restart yang COMMIT (data belum commit tidak terlihat oleh
koneksi lain), dan job-nya ditandai `FAILED` dengan keterangan uji agar tidak
tampak seperti job macet.

### 4.3 Verifikasi terhadap analyzer nyata

Fixture `testdata/serie4-propose-nyata.json` adalah keluaran sesungguhnya
`analyze.py --segmentation propose` untuk `series_04.mp4`: **20 gerakan**,
fps 30, rentang 0..1122 frame.

Tiga jalur independen menghasilkan hash yang sama:

```
Python (hitung ulang manual)  43d3d996745bcbb072048f5e7474b33f695e80f1f499442a2a3fe31310b4ca0a
Go (fixture, TestKanonikNyataSamaDenganPython)  sama, byte-identik (1953 byte)
Go (klien → sidecar hidup :8081)                sama
```

Byte-identik antara dua implementasi berbeda membuktikan aturan kanonisasi tidak
bergantung pada detail pustaka JSON masing-masing.

### 4.4 Pemeriksaan statis

```
go build ./...                     OK
go vet ./...                       OK
go vet -tags integration ./...     OK
gofmt -l .                         kosong
```

---

## 5. Skenario pengujian spesifikasi — peta

| # | Skenario | Uji |
|---|---|---|
| 1 | CSV sama diproses dua kali ⇒ hash sama | `TestCSVSamaDuaKaliHashSama`, `TestKanonikNyataStabil` |
| 2 | CSV beda, batas efektif sama ⇒ hash sama | `TestCSVSetaraMenghasilkanHashSama` |
| 3 | Frame awal/akhir berubah ⇒ hash beda | `TestKanonPekaPadaFrameAwal`, `...Akhir` |
| 4 | Urutan berubah ⇒ hash beda | `TestKanonPekaPadaUrutan` |
| 5 | Batas manual sama ⇒ hash konsisten | `TestKanonDeterministik` |
| 6 | CSV & manual dengan batas efektif sama ⇒ hash sama | `TestKanonTidakBergantungDetik` + `TestCSVSetara...` |
| 7 | Batas tidak valid ditolak sebelum simpan | `TestKanonMenolakBatasTidakSah`, `TestRunTanpaHashBatasDitolak` |
| 8 | Hashing gagal ⇒ tidak ada snapshot "lengkap" | `TestRunTanpaHashBatasDitolak` |
| 9 | Hash sama setelah restart | `TestHashTerbacaSetelahKoneksiBaru` |
| 10 | Snapshot lama mempertahankan hash historis | `TestHashHistorisTidakBerubah` |

---

## 6. Batas T18 (eksplisit)

- Hash membuktikan **identitas data yang di-hash**, bukan kebenaran substantif
  batas. Batas yang salah tetap menghasilkan hash yang sah.
- T18 tidak menilai kualitas segmentasi dan tidak menggantikan verifikasi batas
  oleh reviewer (T05).
- `boundary_source` ikut di-hash, tetapi T18 tidak memutuskan kapan sebuah batas
  boleh menjadi `VERIFIED` — itu alur reviewer.

---

## 7. Catatan operasional

- Migrasi `0009` idempoten (`ADD COLUMN IF NOT EXISTS`, `DROP CONSTRAINT IF
  EXISTS`). Diterapkan lewat `bash scripts/db/migrate.sh asesmenjarakjauh`.
- Run lama (sebelum T18) memiliki `batas_sha256`/`batas_kanonik` NULL. Itu
  berarti **tidak dapat diverifikasi**, bukan "tidak ada batas"; constraint
  pasangan membiarkan keduanya NULL bersama.
- `GET /asesmen-jarak-jauh/jobs/{id}/hasil-ai` kini mengekspos
  `batas_sha256`, `batas_kanonik_version`, dan `batas_sumber` per run.
