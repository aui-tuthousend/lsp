# Konsep: Metode Pengumpulan per Unit (APL-02) + Snapshot Record

> Status: **konsep / belum diimplementasikan**. Disimpan sebagai acuan saat modul
> APL-02 (asesmen mandiri) dikembangkan lebih lanjut. Dokumen ini juga menjadi
> prompt kerja untuk pengembangan lanjutan.

## 1. Masalah

Saat ini modul APL-02 (asesmen mandiri) hanya mendukung **satu jenis pengumpulan
bukti: upload file per unit**. Tabel `independent_assessment_units`
(`be/migrations/07_apl02/0002_independent_assessment_units.sql`) menyimpan
jawaban asesi per unit, dan `independent_assessment_unit_files`
(`.../0003_independent_assessment_unit_files.sql`) menyimpan file unggahan.

Ke depan, tiap unit kompetensi pada satu skema **bisa punya metode pengumpulan
yang berbeda-beda**, misalnya:

- menjawab soal (tes tulis),
- mengumpulkan video,
- essay,
- membuat jadwal penjagaan,
- dan lain-lain.

Dua persoalan yang muncul:

1. **Representasi data** — struktur saat ini (file-only) tidak cukup untuk
   menampung ragam metode tersebut.
2. **Konsistensi history** — daftar metode per unit **diturunkan dari pemetaan
   admin** (3 parameter: skema + potensi asesi + jenis TUK, lihat
   `be/migrations/.../0024_competency_unit_assessment_methods_dimensions.sql`).
   Jika pemetaan admin diubah, record APL-02 lama akan **ikut berubah** dan
   menyebabkan ketidaksesuaian history. Selain itu, tampilan unit saat ini
   masih join live ke master `competency_units` (lihat `unitColumns` di
   `be/internal/features/apl02/adapters/postgres/repo.go`) sehingga rename
   unit pun ikut berubah.

## 2. Keputusan yang sudah diambil

| Aspek | Keputusan |
|---|---|
| Sumber metode per unit | **Diturunkan dari konfigurasi/pemetaan admin** (bukan diisi manual asesor) |
| Strategi history | **Snapshot saat record dibuat** (beku di baris record) |
| Kolom id master | **Tetap dipertahankan** (integritas referensial + filter), hanya untuk tampilan pakai snapshot |
| Struktur multi-metode | **Hub + detail** mengikuti pola MAPA.02 (satu baris per bukti/metode, self-contained) |
| Yang di-snapshot | Teks master: kode + nama unit, kode + nama metode |
| Yang TIDAK di-snapshot | Jawaban asesi (`is_competent`), file/URL, isi soal, jadwal |

## 3. Konsep inti: snapshot saat dibuat

Pola yang dipakai (sudah terbukti pada modul pra-asesmen):

- Simpan **salinan teks master** pada baris record **saat record dibuat**.
- Kolom snapshot bersifat **nullable**; diisi via **subquery ke master** saat
  `INSERT`.
- Tampilan membaca **`COALESCE(snapshot, master_live)`** agar baris lama (yang
  belum punya snapshot) tetap tampil benar.
- Kolom `*_id` tetap disimpan untuk integritas referensial + keperluan filter.

```
Saat record dibuat                       Setelah pemetaan/master diubah
─────────────────────                    ──────────────────────────────
INSERT ... (unit_code, method_code)      master diubah (rename / re-mapping)
   └─ diambil dari master saat itu           │
                                             ▼
                                          record LAMA → tetap pakai snapshot (tidak berubah)  ✅
                                          record BARU → ambil master terbaru                  ✅
```

Efek: history record **beku** — tidak ikut berubah walau master/pemetaan
diubah setelahnya. Record baru tetap mengikuti konfigurasi terbaru.

## 4. APL-02 ke depan: metode per unit beragam

- Tiap unit kompetensi skema dapat memiliki **metode pengumpulan berbeda**
  (tes tulis / video / essay / jadwal / upload file / dll).
- Metode diturunkan dari pemetaan admin → **wajib dibekukan** ke record saat
  kerangka APL-02 di-generate (snapshot).
- Struktur **multi-metode mengikuti pola hub + detail** (seperti MAPA.02):
  satu baris = satu bukti/metode untuk satu unit, dan tiap baris
  **self-contained** (membawa snapshot teks unit + metode).

## 5. Bentuk data (gambaran)

Kerangka APL-02 yang diperluas (menggantikan model file-only):

```
independent_assessment_units                       -- hub: 1 baris per unit
 ├─ id
 ├─ assessment_id
 ├─ competency_unit_id          -- referensi (untuk integritas + filter)
 ├─ unit_code                   -- SNAPSHOT (kode unit saat dibuat)
 ├─ unit_title                  -- SNAPSHOT (judul unit saat dibuat)
 ├─ is_competent                -- jawaban asesi (TIDAK di-snapshot)
 ├─ asesor_is_verified          -- verifikasi asesor (TIDAK di-snapshot)
 └─ timestamps

independent_assessment_unit_evidences              -- detail: 1 baris per metode/bukti
 ├─ id
 ├─ assessment_unit_id          -- FK ke hub di atas
 ├─ assessment_method_id        -- referensi metode (untuk filter)
 ├─ method_code                 -- SNAPSHOT (kode metode saat dibuat)
 ├─ method_name                 -- SNAPSHOT (nama metode saat dibuat)
 ├─ kind                        -- file | text | video | essay | schedule | ...
 ├─ payload                     -- isi spesifik jenis (file_url / jawaban / jadwal)  (TIDAK di-snapshot)
 └─ timestamps
```

Catatan: nama tabel/kolom di atas masih gambaran; penamaan final ditentukan saat
implementasi.

## 6. Yang sudah diimplementasikan (pra-asesmen, modul 10)

Pola snapshot **sudah** diterapkan pada pra-asesmen via migrasi
`be/migrations/10_praasesmen/0025_praasesmen_record_snapshots.sql`:

- `assessment_plan_units` — FR.MAPA.01 (snapshot unit + metode).
- `application_instruments` — FR.MAPA.02 (snapshot instrumen + unit + KUK).
- `assessment_agreement_methods` — FR.AK.01 (snapshot metode + bekukan daftar
  turunan).

Perubahan ini **tidak menyentuh** tabel APL-02 (`independent_assessment_units`
dkk.), jadi **konsep APL-02 di dokumen ini tidak mengubah migrasi 0025**.

## 7. Yang belum / langkah berikutnya

1. Tentukan metode pengumpulan final per jenis (tes tulis, video, essay,
   jadwal, file, dll) beserta bentuk `payload` masing-masing.
2. Rancang migrasi penambahan snapshot + tabel detail bukti pada modul APL-02
   (`07_apl02`).
3. Ubah generator kerangka APL-02 agar mengisi snapshot dari pemetaan admin.
4. Sesuaikan repo APL-02: isi snapshot saat insert, baca
   `COALESCE(snapshot, master)` untuk tampilan.
5. Sesuaikan FE: tampilkan metode per unit + form input sesuai jenis metode.

## 8. Catatan migrasi

Migrasi `0025_praasesmen_record_snapshots.sql` **sudah di-apply** ke DB dev.
Karena ide APL-02 di atas bekerja pada tabel yang **berbeda** (modul `07_apl02`,
bukan `10_praasesmen`), migrasi 0025 **tidak perlu diubah/di-revert** sehubungan
dengan ide ini.
