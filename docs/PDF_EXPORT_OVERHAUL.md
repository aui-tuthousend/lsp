# Perombakan Sistem Ekspor PDF (Bertahap)

Dokumen ini mencatat setiap perubahan pada perombakan ekspor PDF. Tujuan:
meningkatkan kualitas & akurasi output, dan membuat **Halaman 1 & 2** persis
sesuai template resmi (ukuran A4) dengan posisi yang konsisten setiap kali
dijalankan.

## 1. Keputusan lingkup (dikonfirmasi)

| Pertanyaan | Keputusan |
| --- | --- |
| Alur ekspor yang memakai referensi hal.1 & 2 | **Export Pra-Asesmen (semua)** |
| Gaya visual halaman lain | **Seragamkan** ke template resmi (hitam-putih, tabel bergaris) |
| Field yang belum ada di model data | **Ambil data tambahan**, sisanya `—` |

## 2. Arsitektur

### Sebelum
- Library `@react-pdf/renderer` v4.9.2 (client-only, dynamic import).
- Dua dokumen: `ExportPdfDocument` (APL-01+APL-02) dan
  `ExportPraAsesmenDocument` (APL-01/02 + AK.07/AK.04/AK.01/MAPA/AK.02/AK.03).
- Seluruh konten dalam **satu `<Page>` mengalir** dengan paginasi otomatis →
  posisi elemen tidak deterministik.
- Palet slate, tanpa halaman "Daftar Periksa", APL-01 tidak sesuai template.

### Sesudah
- **Design system baru** (`pdf-primitives.tsx`): hitam-putih, satuan pt,
  margin halaman tetap, komponen tabel bergaris penuh (`FormTable`/`FormRow`,
  `DataTable`), kotak centang (`PdfCheckbox`).
- **Halaman 1 & 2 memakai `<Page>` terpisah** → deterministik (tidak bergeser
  antar render). Sisa bagian tetap mengalir di `<Page>` berikutnya.

## 3. Perubahan per tahap

### Tahap 1 — Design system
- `pdf-primitives.tsx`: ditulis ulang.
  - Palet → hitam murni (`INK = #000000`), hapus latar slate.
  - Token: `A4` (595.28×841.89 pt), `PAGE_PADDING` (45 pt ≈ 16 mm).
  - `pdfStyles.docHeader/docTitle/docSubtitle/bagianTitle/subTitle/intro`.
  - Primitif baru: `PdfCheckbox`, `FormTable`, `FormRow`, `DataTable`.
  - Hapus `tableHeader`/`tableRow` lama (tidak dipakai lagi).

### Tahap 2 — Halaman 1: Daftar Periksa Kelengkapan Dokumen
- File baru `checklist-pdf-page.tsx`.
- Judul 2 baris (tengah, tebal, kapital): "DAFTAR PERIKSA KELENGKAPAN DOKUMEN
  ASESI" + "SKEMA {nama skema}".
- Tabel bergaris penuh. Kolom: `NO 6% | JENIS DOKUMEN 55% | ADA 9% | TIDAK 9%
  | KETERANGAN 21%` (header STATUS* menggabungkan ADA+TIDAK).
- Baris seksi: A. PELAKSANAAN ASESMEN, INSTRUMEN ASESMEN (MAPA.01-MAPA.02),
  B. KEPUTUSAN :, dengan 13 item dokumen (FR.APL.01/02, FR.AK.07/04/01, FR.AI.01,
  FR.IA.02/03/05/06, FR.AK.02/03) sesuai urutan & teks referensi.
- Blok tanggal (`…, … 2026`) + label `ASOSOR` + garis tanda tangan.

### Tahap 3 — Halaman 2: Formulir Permohonan (FR.APL.01)
- `apl01-pdf-page.tsx`: ditulis ulang (nama ekspor `Apl01PdfSection` tetap).
- Judul 2 baris: "FORMULIR PERMOHONAN SERTIFIKASI KOMPETENSI KERJA" +
  "BIDANG SATUAN PENGAMANAN - {nama skema}".
- **Bagian 1: Rincian Data Peserta**
  - a. Data Pribadi: Nomor KTP/SIM, Nama Lengkap, Tempat/Tanggal lahir,
    Jenis Kelamin (teks statis), Kebangsaan, Alamat Rumah (+ Kode pos),
    Nomor Telepon/HP (Rumah + HP), Alamat Email.
  - b. Data Pendidikan Formal: Nama Institusi, Jurusan/program, Strata,
    Tahun lulus.
  - c. Data Pekerjaan: Nama Perusahaan, Jabatan, Alamat, No Telp/fax.
  - Strip "Nama yang akan diikutsertakan…" (20 kotak, flex agar pas).
- **Bagian 2: Data Sertifikasi**: Skema Sertifikasi, Nomor, Tujuan Asesmen
  (4 kotak centang: Sertifikasi, Rekognisi Pembelajaran Lampau, Sertifikasi
  Ulang, Pengakuan Kompetensi Terkini (PKT)).
- Kolom label 30%, nilai 70% (garis penuh).

### Tahap 4 — View-model APL-01
- `-apl01.ts`: ditambah field `email`, `postalCode`, `formalEducation`,
  `occupationDetail`, `participantName`, `purposeKey`.
- `Apl01BuildContext`: tambah `email?`, `occupation?`.
- Field tanpa master diisi `—`.

### Tahap 5 — Penyambungan data
- `export-pra-asesmen-dialog.tsx` & `export-application-dialog.tsx`:
  - Ambil data pekerjaan via `useOccupationByUser(userId, session)`.
  - `schemaCode` memakai `schema.schema_code ?? schema.code`.
  - Status loading memperhitungkan query pekerjaan.

### Tahap 6 — Penyusunan dokumen
- `export-pra-asesmen-document.tsx`:
  - `<Page>` 1 → `ChecklistPdfPage`.
  - `<Page>` 2 → `Apl01PdfSection`.
  - `<Page>` berikutnya → APL-02 + bagian pra-asesmen (mengalir).

### Tahap 7 — Penyeragaman gaya
- `apl02-pdf-page.tsx` & `pra-section-pdf-page.tsx`: tabel memakai `DataTable`
  (bergaris penuh) agar seragam dengan template resmi.

### Tahap 8 — Pratinjau HTML
- `apl01-form-view.tsx`: ditulis ulang agar identik dengan Halaman 2 PDF
  (struktur, label, urutan, kotak centang).

### Tahap 9 — Ceklis di alur Permohonan + pratinjau
- `export-pdf-document.tsx` (alur **Export Permohonan**, dipakai halaman Admin
  LSP): kini juga diawali Halaman 1 (daftar periksa) + Halaman 2 (APL-01) +
  APL-02, memakai `<Page>` terpisah (deterministik).
- `-checklist.ts` (**baru**): data statis daftar periksa (netral, tanpa
  `@react-pdf/renderer`) → dipakai bersama PDF & pratinjau HTML.
- `checklist-form-view.tsx` (**baru**): pratinjau HTML daftar periksa.
- Tab "Daftar Periksa" ditambahkan di `export-application-dialog.tsx` &
  `export-pra-asesmen-dialog.tsx` (jadi tab pertama).

### Tahap 10 — Ceklis terisi otomatis dari data
- Kotak ceklis kini **menampilkan tanda centang sesuai data** (bukan blanko kosong).
- `use-checklist-statuses.ts` (**baru**): hook yang menghitung status tiap item
  dari data permohonan + formulir pra-asesmen (React Query, ter-dedupe).
- `pdf-primitives.tsx`: `PdfCheckbox` mendukung `checked` — tanda centang digambar
  dengan SVG (`Svg` + `Path`).
- `checklist-pdf-page.tsx` & `checklist-form-view.tsx`: menerima prop `statuses`.
- `export-pdf-document.tsx` & `export-pra-asesmen-document.tsx`: menerima
  `checklistStatuses`; dialog meneruskannya.

Pemetaan item → sumber data:

| No | Item | Sumber |
| --- | --- | --- |
| 1 | FR.APL.01 | permohonan selalu ada → ADA |
| 2 | Berkas Persyaratan Dasar & Administrasi | semua dokumen wajib terunggah |
| 3 | FR.APL.02 | asesmen mandiri ada |
| 4 | Dokumen Hasil Laporan Pelaksanaan Tugas | belum ada sumber → dibiarkan kosong |
| 5 | FR.AK.07 | form AK.07 ada |
| 6 | FR.AK.04 | form AK.04 ada |
| 7 | FR.AK.01 | form AK.01 ada |
| 8–11 | Instrumen (AI.01 / IA.02 / IA.03 / IA.05-06) | peta instrumen (MAPA.02) ada |
| 12 | FR.AK.02 | form AK.02 ada |
| 13 | FR.AK.03 | form AK.03 ada |

Status `ADA` bila data ada, `TIDAK` bila belum; item tanpa sumber dibiarkan kosong
(agar tidak salah menandai).

### Tahap 11 — Blok tanda tangan Halaman 1
- Baris tanggal kini menampilkan **tanggal permohonan dibuat** (`apl01.createdAt`,
  mis. "1 Desember 2026"), bukan "2026" yang di-hardcode.
- Label diperbaiki: `ASOSOR` → `ASESOR`.
- Baris nama menampilkan **nama asesor** (`detail.assignment.asesor_name`) di dalam
  tanda kurung; bila kosong tetap `(................................)`.
- Formasi garis disamakan dengan referensi: blok ttd rata kanan (lebar 25%) berisi
  tanggal → `ASESOR` → garis `(................................)` → nama asesor.
- Prop baru `checklistDate` & `checklistAsesorName` diteruskan lewat
  `export-pdf-document.tsx` / `export-pra-asesmen-document.tsx` & kedua dialog.

### Tahap 12 — Ceklis "Tujuan Asesmen" Halaman 2
- `apl01-pdf-page.tsx`: `PurposeCell` kini memakai `PdfCheckbox` (tanda centang
  digambar) dan menerima `purposeKey` — kotak tercentang sesuai tujuan asesmen
  yang dipilih (`data.purposeKey`). Sebelumnya kotak hanya garis kosong.
- Sudah konsisten dengan pratinjau HTML (`apl01-form-view.tsx`) yang memang
  memakai `Box checked`.

## 4. Spesifikasi tata letak Halaman 1 & 2

| Aspek | Nilai |
| --- | --- |
| Ukuran halaman | A4 (210×297 mm = 595.28×841.89 pt) |
| Margin | 45 pt (≈16 mm) tiap sisi |
| Font | Helvetica; tebal untuk judul/label kolom |
| Judul dokumen | 11 pt tebal (tengah), subjudul 10 pt tebal |
| Teks isi | 9 pt; catatan/intro 8 pt; label field 7.5 pt |
| Garis | Luar 0.75 pt, dalam 0.75 pt, warna hitam |
| Padding sel | 3 pt vertikal, 3–4 pt horizontal |

## 5. Asumsi & keterbatasan data

- **Nama skema** diambil dari master skema (dinamis). Agar tampil persis seperti
  referensi, nama skema diharapkan "Okupasi Gada Pratama" / "Gada Pratama".
  Prefiks "SKEMA " dan "BIDANG SATUAN PENGAMANAN - " bersifat tetap.
- **Pendidikan formal** (institusi/jurusan/tahun lulus) belum ada di master →
  diisi `—`; kolom **Strata** diisi dari pendidikan terakhir.
- **Email asesi**: belum tersedia endpoint per-user untuk admin → diisi `—`.
  (Dapat dilengkapi saat endpoint tersedia.)
- **Nomor telepon rumah** terpisah belum ada → `Rumah: —`, `HP:` dari profil.
- **Kotak centang** pada Halaman 1 & Tujuan Asesmen dirender kosong (mengikuti
  template referensi yang berupa blanko).

## 6. Verifikasi

- `npm run typecheck` → **lolos** (0 error).
- Konsistensi: Halaman 1 & 2 memakai `<Page>` terpisah sehingga posisi elemen
  tidak bergantung panjang konten → hasil identik tiap kali dijalankan.

## 7. Perubahan file

| File | Aksi |
| --- | --- |
| `export/pdf-primitives.tsx` | Tulis ulang (design system baru) |
| `export/checklist-pdf-page.tsx` | **Baru** (Halaman 1) |
| `export/apl01-pdf-page.tsx` | Tulis ulang (Halaman 2) |
| `export/-apl01.ts` | Perluas view-model |
| `export/export-pra-asesmen-document.tsx` | Susun ulang (halaman deterministik) |
| `export/export-pdf-document.tsx` | Tambah Halaman 1 (ceklis) + struktur deterministik |
| `export/-checklist.ts` | **Baru** (data daftar periksa, netral) |
| `export/checklist-form-view.tsx` | **Baru** (pratinjau HTML ceklis) |
| `export/export-pra-asesmen-dialog.tsx` | Ambil data pekerjaan + kode skema; tab ceklis |
| `export/export-application-dialog.tsx` | Ambil data pekerjaan + kode skema; tab ceklis |
| `export/apl02-pdf-page.tsx` | Seragamkan tabel (DataTable) |
| `export/pra-section-pdf-page.tsx` | Seragamkan tabel (DataTable) |
| `export/apl01-form-view.tsx` | Selaraskan pratinjau HTML |
