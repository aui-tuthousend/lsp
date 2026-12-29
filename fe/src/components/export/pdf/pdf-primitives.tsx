// Primitif bersama untuk dokumen PDF export (gaya form resmi LSP/BNSP).
//
// Perombakan bertahap (lihat docs/PDF_EXPORT_OVERHAUL.md):
//  - Palet diubah ke hitam-putih murni (form resmi, bukan lagi slate).
//  - Semua ukuran memakai satuan pt agar presisi & deterministik.
//  - Ditambah primitif tabel form bergaris penuh (FormTable/FormRow) yang
//    dipakai Halaman 1 (Daftar Periksa) & Halaman 2 (Formulir Permohonan).
//
// Modul ini HANYA di-load dinamis di sisi klien (lihat export-*-dialog) agar
// tidak ikut bundel SSR.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { ReactNode } from 'react'

/** Warna tinta & garis form (hitam murni sesuai template resmi). */
export const INK = '#000000'

/** A4 dalam pt (1mm ≈ 2.8346pt): 210mm × 297mm. */
export const A4 = { width: 595.28, height: 841.89 }

/**
 * Margin halaman standar (≈16mm) dipakai untuk seluruh dokumen agar tepi
 * konsisten. Nilai pt (bukan %) supaya posisi tidak bergeser antar-render.
 */
export const PAGE_PADDING = { top: 45, bottom: 45, horizontal: 45 }

export const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: PAGE_PADDING.top,
    paddingBottom: PAGE_PADDING.bottom,
    paddingHorizontal: PAGE_PADDING.horizontal,
    fontSize: 9,
    fontFamily: 'Helvetica',
    color: INK,
    lineHeight: 1.35,
  },
  // --- Judul dokumen ---
  docHeader: { textAlign: 'center', marginBottom: 10 },
  docTitle: { fontSize: 11, fontFamily: 'Helvetica-Bold', textAlign: 'center', lineHeight: 1.3 },
  docSubtitle: { fontSize: 10, fontFamily: 'Helvetica-Bold', textAlign: 'center', marginTop: 2, lineHeight: 1.3 },
  // --- Header lama (dipakai blok bagian) ---
  header: {
    borderBottomWidth: 1,
    borderBottomColor: INK,
    paddingBottom: 6,
    marginBottom: 10,
    textAlign: 'center',
  },
  headerTitle: { fontSize: 11, fontFamily: 'Helvetica-Bold' },
  headerSubtitle: { fontSize: 9, marginTop: 2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  section: { marginBottom: 10 },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    borderBottomWidth: 0.75,
    borderBottomColor: INK,
    paddingBottom: 2,
    marginBottom: 5,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  field: { width: '50%', marginBottom: 4, paddingRight: 8 },
  fieldFull: { width: '100%', marginBottom: 4 },
  fieldLabel: { fontSize: 7.5, color: '#334155' },
  fieldValue: { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  th: { fontSize: 7.5, fontFamily: 'Helvetica-Bold' },
  footer: { marginTop: 16, flexDirection: 'row', justifyContent: 'flex-end' },
  signBox: { width: '45%', textAlign: 'center' },
  signImage: { height: 40, marginTop: 8, marginBottom: 4, objectFit: 'contain' },
  signSpace: { height: 40, marginTop: 8, marginBottom: 4 },
  signLine: { marginTop: 34, borderTopWidth: 0.5, borderTopColor: INK, paddingTop: 3 },
  muted: { color: '#334155' },

  // --- Tabel form bergaris penuh (Halaman 1 & 2) ---
  formTable: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  formRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: INK,
  },
  formRowLast: { flexDirection: 'row' },
  formLabelCell: {
    width: '30%',
    borderRightWidth: 0.75,
    borderRightColor: INK,
    paddingVertical: 3,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  formValueCell: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    paddingVertical: 3,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  // --- Tabel data bergaris penuh (bagian lain, agar seragam) ---
  dataTable: { borderWidth: 0.75, borderColor: INK, marginBottom: 4 },
  dataHeadRow: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  dataRow: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  dataRowLast: { flexDirection: 'row' },
  dataCell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 3 },
  dataCellLast: { paddingVertical: 3, paddingHorizontal: 3 },
  // Judul sub-bagian (a. / b. / c.) — di luar kotak tabel.
  subTitle: { fontSize: 9, fontFamily: 'Helvetica-Bold', marginTop: 6, marginBottom: 3 },
  // Judul bagian besar (Bagian 1 / Bagian 2).
  bagianTitle: { fontSize: 9.5, fontFamily: 'Helvetica-Bold', marginTop: 8, marginBottom: 2 },
  intro: { fontSize: 8, marginBottom: 4, lineHeight: 1.35 },
})

export function PdfHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={pdfStyles.header}>
      <Text style={pdfStyles.headerTitle}>{title}</Text>
      <Text style={pdfStyles.headerSubtitle}>{subtitle}</Text>
    </View>
  )
}

export function PdfField({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <View style={full ? pdfStyles.fieldFull : pdfStyles.field}>
      <Text style={pdfStyles.fieldLabel}>{label}</Text>
      <Text style={pdfStyles.fieldValue}>{value}</Text>
    </View>
  )
}

export function PdfSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={pdfStyles.section} wrap={false}>
      <Text style={pdfStyles.sectionTitle}>{title}</Text>
      {children}
    </View>
  )
}

/** Kotak centang resmi (kotak bergaris + tanda centang + label opsional). */
export function PdfCheckbox({ checked, label, size = 8 }: { checked?: boolean; label?: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderWidth: 0.75,
          borderColor: INK,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? (
          // Tanda centang: bentuk "L" (border kanan + bawah) diputar 45°.
          <View
            style={{
              width: size * 0.35,
              height: size * 0.7,
              borderRightWidth: 1,
              borderBottomWidth: 1,
              borderColor: INK,
              transform: 'rotate(45deg)',
              marginBottom: size * 0.25,
            }}
          />
        ) : null}
      </View>
      {label ? <Text style={{ marginLeft: 3 }}>{label}</Text> : null}
    </View>
  )
}

/**
 * Kotak tabel form bergaris penuh. Isi dengan baris <FormRow>.
 * Baris terakhir otomatis tanpa garis bawah agar tepi kotak tetap rapi.
 */
export function FormTable({ children }: { children: ReactNode }) {
  return <View style={pdfStyles.formTable}>{children}</View>
}

/** Satu baris label | nilai pada tabel form. `last` menghilangkan garis bawah. */
export function FormRow({ label, children, last }: { label?: string; children: ReactNode; last?: boolean }) {
  return (
    <View style={last ? pdfStyles.formRowLast : pdfStyles.formRow}>
      {label !== undefined ? (
        <View style={pdfStyles.formLabelCell}>
          <Text>{label}</Text>
        </View>
      ) : null}
      <View style={pdfStyles.formValueCell}>{children}</View>
    </View>
  )
}

/**
 * Tabel data bergaris penuh (header + baris) untuk bagian selain Halaman 1 & 2.
 * `widths` opsional (persen) — default kolom sama lebar.
 */
export function DataTable({
  columns,
  rows,
  widths,
}: {
  columns: string[]
  rows: string[][]
  widths?: string[]
}) {
  const w =
    widths && widths.length === columns.length ? widths : columns.map(() => `${Math.floor(100 / columns.length)}%`)
  const lastCol = columns.length - 1
  return (
    <View style={pdfStyles.dataTable}>
      <View style={pdfStyles.dataHeadRow}>
        {columns.map((column, index) => (
          <View key={index} style={[index === lastCol ? pdfStyles.dataCellLast : pdfStyles.dataCell, { width: w[index] }]}>
            <Text style={pdfStyles.th}>{column}</Text>
          </View>
        ))}
      </View>
      {rows.length === 0 ? (
        <View style={pdfStyles.dataRowLast}>
          <View style={[pdfStyles.dataCellLast, { width: '100%' }]}>
            <Text style={pdfStyles.muted}>—</Text>
          </View>
        </View>
      ) : (
        rows.map((row, rowIndex) => (
          <View key={rowIndex} style={rowIndex === rows.length - 1 ? pdfStyles.dataRowLast : pdfStyles.dataRow}>
            {row.map((cell, cellIndex) => (
              <View
                key={cellIndex}
                style={[cellIndex === row.length - 1 ? pdfStyles.dataCellLast : pdfStyles.dataCell, { width: w[cellIndex] }]}
              >
                <Text>{cell || '—'}</Text>
              </View>
            ))}
          </View>
        ))
      )}
    </View>
  )
}

/**
 * Blok tanda tangan pada area footer: label peran, gambar QR verifikasi
 * (bila tersedia), lalu garis + nama penanda tangan.
 */
export function PdfSignature({ role, name, qrDataUrl }: { role: string; name?: string; qrDataUrl?: string }) {
  return (
    <View style={pdfStyles.signBox}>
      <Text>{role}</Text>
      {qrDataUrl ? <Image src={qrDataUrl} style={pdfStyles.signImage} /> : <View style={pdfStyles.signSpace} />}
      <View style={pdfStyles.signLine}>
        <Text>{name ?? ' '}</Text>
      </View>
    </View>
  )
}
