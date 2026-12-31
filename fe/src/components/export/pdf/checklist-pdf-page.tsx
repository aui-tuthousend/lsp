// Halaman 1 dokumen export Pra-Asesmen: "Daftar Periksa Kelengkapan Dokumen
// Asesi". Tata letak mengikuti template resmi (presisi referensi):
//  - Judul 2 baris (tengah, tebal, kapital).
//  - Tabel bergaris penuh: NO | JENIS DOKUMEN | STATUS* (ADA/TIDAK) | KETERANGAN.
//  - Baris seksi (A / INSTRUMEN ASESMEN / B) & baris item.
//  - Blok tanggal (tanggal permohonan) + tanda tangan (ASESOR + nama) di bawah tabel.
//
// Hanya di-load dinamis di sisi klien (lihat export-pra-asesmen-dialog).

import { StyleSheet, Text, View } from '@react-pdf/renderer'
import {
  buildChecklistRows,
  CHECKLIST_COLUMNS as COL,
  type ChecklistInstrument,
  type ChecklistStatuses,
} from '../models/-checklist'
import { FormTable, INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 3 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 3 },
  center: { textAlign: 'center' },
  muted: { color: '#64748b', fontStyle: 'italic' },
  fullCell: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingVertical: 3, paddingHorizontal: 3 },
})

/** Halaman 1: Daftar Periksa Kelengkapan Dokumen Asesi. */
export function ChecklistPdfPage({
  schemaName,
  statuses,
  instruments,
  dateText = '',
  asesorName = '',
}: {
  schemaName: string
  statuses?: ChecklistStatuses
  /** Daftar instrumen (FR.MAPA.02); kosong/undefined → baris "Belum ditentukan". */
  instruments?: ChecklistInstrument[]
  /** Tanggal (mis. tanggal permohonan dibuat) yang ditampilkan di baris tanggal. */
  dateText?: string
  /** Nama asesor untuk baris tanda tangan. */
  asesorName?: string
}) {
  const rows = buildChecklistRows(instruments)
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>DAFTAR PERIKSA KELENGKAPAN DOKUMEN ASESI</Text>
        <Text style={pdfStyles.docSubtitle}>SKEMA {schemaName.toUpperCase()}</Text>
      </View>

      <FormTable>
        {/* Header baris 1: STATUS* menggabungkan kolom ADA & TIDAK. */}
        <View style={styles.row}>
          <View style={[styles.cell, { width: COL.no }]}>
            <Text style={styles.center}>NO</Text>
          </View>
          <View style={[styles.cell, { width: COL.jenis }]}>
            <Text style={styles.center}>JENIS DOKUMEN</Text>
          </View>
          <View style={[styles.cell, { width: '18%' }]}>
            <Text style={styles.center}>STATUS*</Text>
          </View>
          <View style={[styles.cellLast, { width: COL.ket }]}>
            <Text style={styles.center}>KETERANGAN</Text>
          </View>
        </View>
        {/* Header baris 2: sub-kolom ADA & TIDAK. */}
        <View style={styles.row}>
          <View style={[styles.cell, { width: COL.no }]}>
            <Text> </Text>
          </View>
          <View style={[styles.cell, { width: COL.jenis }]}>
            <Text> </Text>
          </View>
          <View style={[styles.cell, { width: COL.ada }]}>
            <Text style={styles.center}>ADA</Text>
          </View>
          <View style={[styles.cell, { width: COL.tidak }]}>
            <Text style={styles.center}>TIDAK</Text>
          </View>
          <View style={[styles.cellLast, { width: COL.ket }]}>
            <Text> </Text>
          </View>
        </View>

        {rows.map((row, index) => {
          const last = index === rows.length - 1
          const rowStyle = last ? styles.rowLast : styles.row
          if (row.kind === 'section') {
            return (
              <View key={index} style={rowStyle}>
                <View style={styles.fullCell}>
                  <Text>{row.text}</Text>
                </View>
              </View>
            )
          }
          if (row.kind === 'sub') {
            return (
              <View key={index} style={rowStyle}>
                <View style={[styles.cell, { width: COL.no }]}>
                  <Text> </Text>
                </View>
                <View style={styles.fullCell}>
                  <Text>{row.text}</Text>
                </View>
              </View>
            )
          }
          return (
            <View key={index} style={rowStyle}>
              <View style={[styles.cell, { width: COL.no }]}>
                <Text>{row.no}</Text>
              </View>
              <View style={[styles.cell, { width: COL.jenis }]}>
                <Text style={row.muted ? styles.muted : undefined}>{row.text}</Text>
              </View>
              <View style={[styles.cell, { width: COL.ada, alignItems: 'center' }]}>
                <PdfCheckbox checked={statuses?.[row.id] === 'ada'} />
              </View>
              <View style={[styles.cell, { width: COL.tidak, alignItems: 'center' }]}>
                <PdfCheckbox checked={statuses?.[row.id] === 'tidak'} />
              </View>
              <View style={[styles.cellLast, { width: COL.ket }]}>
                <Text> </Text>
              </View>
            </View>
          )
        })}
      </FormTable>

      {/* Blok tanggal & tanda tangan (mengikuti pratinjau HTML). */}
      <View style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'flex-end', paddingRight: 15 }}>
        <View style={{ width: '25%', alignItems: 'center' }}>
          {dateText ? <Text>{dateText}</Text> : null}
          <Text style={{ marginTop: 4 }}>ASESOR</Text>
          <Text style={{ marginTop: 60 }}>(................................)</Text>
          <Text>{asesorName.trim() ? asesorName : '(................................)'}</Text>
        </View>
      </View>
    </View>
  )
}
