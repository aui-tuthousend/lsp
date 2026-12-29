// Bagian PDF FR.AK.04 — "Formulir Banding Asesmen".
// Tata letak mengikuti blanko resmi: judul, tabel header info, tabel pertanyaan
// Ya/Tidak, tabel unit (kosong), alasan banding, catatan hak banding, lalu baris
// tanda tangan asesi. Hanya di-load dinamis di sisi klien.

import { StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ak04FormData } from '../models/-ak04'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 4 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  center: { textAlign: 'center' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
})

/** Tabel header info (Skema/Nomor/Peserta/Asesor/TUK/Tanggal Asesmen). */
function HeaderTable({ data }: { data: Ak04FormData }) {
  const rows = [
    { label: 'Skema Sertifikasi', value: data.schemaName },
    { label: 'Nomor Skema', value: data.schemaCode },
    { label: 'Nama Peserta', value: data.asesiName },
    { label: 'Nama Asesor', value: data.asesorName },
    { label: 'Tempat Uji Kompetensi', value: data.tuk },
    { label: 'Tanggal Asesmen', value: data.assessmentDate },
  ]
  return (
    <View style={styles.box}>
      {rows.map((row, index) => (
        <View key={row.label} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
          <View style={[styles.cell, { width: '32%' }]}>
            <Text>{row.label}</Text>
          </View>
          <View style={[styles.cellLast, { width: '68%' }]}>
            <Text>: {row.value}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

/** Tabel pertanyaan Ya/Tidak + unit (kosong) + alasan + hak banding. */
function QuestionTable({ data }: { data: Ak04FormData }) {
  return (
    <View style={styles.box}>
      {/* Header kolom. */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '68%' }]}>
          <Text>
            Jawablah dengan <Text style={styles.bold}>Ya</Text> atau <Text style={styles.bold}>Tidak</Text>{' '}
            pertanyaan-pertanyaan berikut ini :
          </Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '16%' }]}>
          <Text style={styles.bold}>YA</Text>
        </View>
        <View style={[styles.cellLast, styles.center, { width: '16%' }]}>
          <Text style={styles.bold}>TIDAK</Text>
        </View>
      </View>

      {/* Pertanyaan. */}
      {data.questions.map((item, index) => (
        <View key={index} style={styles.row}>
          <View style={[styles.cell, { width: '68%' }]}>
            <Text>{item.question}</Text>
          </View>
          <View style={[styles.cell, { width: '16%', alignItems: 'center' }]}>
            <PdfCheckbox checked={item.answer === true} />
          </View>
          <View style={[styles.cellLast, { width: '16%', alignItems: 'center' }]}>
            <PdfCheckbox checked={item.answer === false} />
          </View>
        </View>
      ))}

      {/* Keputusan asesmen yang dibanding. */}
      <View style={styles.row}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text>Banding ini diajukan atas Keputusan Asesmen yang dibuat terhadap:</Text>
        </View>
      </View>

      {/* Sub-tabel unit (Kode Unit | Judul Unit). */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '40%' }]}>
          <Text style={styles.bold}>Kode Unit</Text>
        </View>
        <View style={[styles.cellLast, { width: '60%' }]}>
          <Text style={styles.bold}>Judul Unit</Text>
        </View>
      </View>
      {[0, 1].map((index) => (
        <View key={index} style={styles.row}>
          <View style={[styles.cell, { width: '40%', minHeight: 14 }]}>
            <Text> </Text>
          </View>
          <View style={[styles.cellLast, { width: '60%', minHeight: 14 }]}>
            <Text> </Text>
          </View>
        </View>
      ))}

      {/* Alasan banding. */}
      <View style={styles.row}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text>Banding ini diajukan atas alasan sebagai berikut :</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cellLast, { width: '100%', minHeight: 72 }]}>
          <Text>{data.reason}</Text>
        </View>
      </View>

      {/* Catatan hak banding. */}
      <View style={styles.rowLast}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text>
            Anda mempunyai hak mengajukan banding jika Anda mendapatkan hasil yang Tidak Sah dan/atau Proses Tidak Sah
            atau Tidak Adil
          </Text>
        </View>
      </View>
    </View>
  )
}

/** Halaman FR.AK.04 (judul + header info + tabel pertanyaan + ttd asesi). */
export function Ak04PdfSection({ data }: { data: Ak04FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FR.AK-04: FORMULIR BANDING ASESMEN</Text>
      </View>

      <HeaderTable data={data} />
      <QuestionTable data={data} />

      {/* Baris tanda tangan asesi (format blanko). */}
      <View style={{ marginTop: 24, flexDirection: 'row' }}>
        <Text>Tanda tangan Asesi: ................................</Text>
        <Text style={{ marginLeft: 24 }}>Tanggal : ................................</Text>
      </View>
    </View>
  )
}
