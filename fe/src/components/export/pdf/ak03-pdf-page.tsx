// Bagian PDF FR.AK.03 — "Umpan Balik Asesi".
// Tata letak mengikuti blanko resmi: header skema, tabel umpan balik komponen
// (kolom Ya/Tidak + catatan), catatan lainnya, lalu tabel tanda tangan asesi
// (dengan QR verifikasi bila ada). Hanya di-load dinamis di sisi klien.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ak03FormData, Ak03Signer } from '../models/-ak03'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

// Lebar kolom tabel umpan balik: Komponen | Hasil (Ya+Tidak) | Catatan.
const COMPONENT_WIDTH = '40%'
const RESULT_WIDTH = '20%'
const NOTE_WIDTH = '40%'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 4 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  center: { alignItems: 'center', justifyContent: 'center' },
})

/** Tabel header skema (Skema/Judul/Nomor, TUK, Asesor, Asesi, Tanggal Asesmen). */
function HeaderTable({ data }: { data: Ak03FormData }) {
  return (
    <View style={styles.box}>
      {/* Skema Sertifikasi (2 baris) | Judul / Nomor. */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Skema Sertifikasi (KKNI/Okupasi/Klaster)</Text>
        </View>
        <View style={{ width: '70%' }}>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '22%' }]}>
              <Text>Judul</Text>
            </View>
            <View style={[styles.cellLast, { width: '78%' }]}>
              <Text>: {data.schemaName}</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '22%' }]}>
              <Text>Nomor</Text>
            </View>
            <View style={[styles.cellLast, { width: '78%' }]}>
              <Text>: {data.schemaCode}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* TUK / Nama Asesor / Nama Asesi. */}
      {[
        { label: 'TUK', value: data.tuk },
        { label: 'Nama Asesor', value: data.asesorName },
        { label: 'Nama Asesi', value: data.asesiName },
      ].map((item) => (
        <View key={item.label} style={styles.row}>
          <View style={[styles.cell, { width: '30%' }]}>
            <Text>{item.label}</Text>
          </View>
          <View style={[styles.cellLast, { width: '70%' }]}>
            <Text>{item.value}</Text>
          </View>
        </View>
      ))}

      {/* Tanggal Asesmen (2 baris) | Mulai / Selesai. */}
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Tanggal Asesmen</Text>
        </View>
        <View style={{ width: '70%' }}>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '22%' }]}>
              <Text>Mulai</Text>
            </View>
            <View style={[styles.cellLast, { width: '78%' }]}>
              <Text>: {data.startAt}</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '22%' }]}>
              <Text>Selesai</Text>
            </View>
            <View style={[styles.cellLast, { width: '78%' }]}>
              <Text>: {data.endAt}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

/** Tabel umpan balik komponen (KOMPONEN | Hasil Ya/Tidak | Catatan) + catatan lain. */
function FeedbackTable({ data }: { data: Ak03FormData }) {
  return (
    <View style={styles.box}>
      {/* Header dua baris: Komponen (2 baris) | Hasil (Ya/Tidak) | Catatan (2 baris). */}
      <View style={styles.row}>
        <View style={[styles.cell, styles.center, { width: COMPONENT_WIDTH }]}>
          <Text style={styles.bold}>KOMPONEN</Text>
        </View>
        <View style={[styles.cell, { width: RESULT_WIDTH }]}>
          {/* Kelompok "Hasil": label di atas, sub-kolom Ya/Tidak di bawah. */}
          <View style={[styles.row, styles.center]}>
            <Text style={styles.bold}>Hasil</Text>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, styles.center, { width: '50%' }]}>
              <Text style={styles.bold}>Ya</Text>
            </View>
            <View style={[styles.cellLast, styles.center, { width: '50%' }]}>
              <Text style={styles.bold}>Tidak</Text>
            </View>
          </View>
        </View>
        <View style={[styles.cellLast, styles.center, { width: NOTE_WIDTH }]}>
          <Text style={styles.bold}>Catatan/Komentar Asesi</Text>
        </View>
      </View>

      {/* Baris per komponen: teks | Ya | Tidak | catatan. */}
      {data.rows.length === 0 ? (
        <View style={styles.row}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text style={pdfStyles.muted}>—</Text>
          </View>
        </View>
      ) : (
        data.rows.map((row, index) => (
          <View key={index} style={styles.row}>
            <View style={[styles.cell, { width: COMPONENT_WIDTH }]}>
              <Text>{row.component}</Text>
            </View>
            <View style={[styles.cell, styles.center, { width: '10%' }]}>
              <PdfCheckbox checked={row.result === true} />
            </View>
            <View style={[styles.cell, styles.center, { width: '10%' }]}>
              <PdfCheckbox checked={row.result === false} />
            </View>
            <View style={[styles.cellLast, { width: NOTE_WIDTH }]}>
              <Text>{row.note.trim() ? row.note : ' '}</Text>
            </View>
          </View>
        ))
      )}

      {/* Catatan/komentar lainnya (baris penuh). */}
      <View style={styles.rowLast}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text style={styles.bold}>Catatan/komentar lainnya (apabila ada) :</Text>
          <Text>{data.otherNotes.trim() ? data.otherNotes : ' '}</Text>
        </View>
      </View>
    </View>
  )
}

/** Tabel tanda tangan asesi (2 kolom) dengan QR verifikasi bila ada. */
function SignatureTable({ signers }: { signers: Ak03Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text style={styles.bold}>Asesi :</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Nama</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>: {asesi?.name ?? ''}</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Tanda tangan dan Tanggal</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%', minHeight: 56 }]}>
          <Text>: </Text>
          {asesi?.qrDataUrl ? <Image src={asesi.qrDataUrl} style={{ width: 48, height: 48, marginTop: 3 }} /> : null}
        </View>
      </View>
    </View>
  )
}

/** Halaman FR.AK.03 (judul + header + tabel umpan balik + ttd). */
export function Ak03PdfSection({ data }: { data: Ak03FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FR.AK.03: UMPAN BALIK ASESI</Text>
      </View>

      <HeaderTable data={data} />

      <Text style={{ marginBottom: 4 }}>Umpan balik dari Asesi (diisi oleh Asesi setelah pengambilan keputusan):</Text>

      <FeedbackTable data={data} />
      <SignatureTable signers={data.signers} />
    </View>
  )
}
