// Bagian PDF FR.AK.01 — "Persetujuan Asesmen dan Kerahasiaan".
// Tata letak mengikuti blanko resmi: judul + pengantar, header skema, bukti yang
// akan dikumpulkan, pelaksanaan asesmen, 3 pernyataan, lalu tabel tanda tangan
// (Nama | Tanggal | Tanda Tangan QR). Hanya di-load dinamis di sisi klien.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ak01FormData, Ak01Signer } from '../models/-ak01'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 4 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  evidenceItem: { width: '50%', flexDirection: 'row', marginBottom: 3, paddingRight: 6 },
})

/** Tabel header skema (Skema Sertifikasi/Judul/Nomor, TUK, Asesor, Asesi). */
function HeaderTable({ data }: { data: Ak01FormData }) {
  return (
    <View style={styles.box}>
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
              <Text>{data.schemaName}</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '22%' }]}>
              <Text>Nomor</Text>
            </View>
            <View style={[styles.cellLast, { width: '78%' }]}>
              <Text>{data.schemaCode}</Text>
            </View>
          </View>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>TUK</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%' }]}>
          <Text>{data.tuk}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Nama Asesor</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%' }]}>
          <Text>{data.asesorName}</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Nama Asesi</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%' }]}>
          <Text>{data.asesiName}</Text>
        </View>
      </View>
    </View>
  )
}

/** Tabel "Bukti yang akan dikumpulkan" (daftar metode asesmen, dicentang). */
function EvidenceTable({ data }: { data: Ak01FormData }) {
  return (
    <View style={styles.box}>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Bukti yang akan dikumpulkan :</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%', flexDirection: 'row', flexWrap: 'wrap' }]}>
          {data.evidence.length === 0 ? (
            <Text style={pdfStyles.muted}>—</Text>
          ) : (
            data.evidence.map((label, index) => (
              <View key={index} style={styles.evidenceItem}>
                <PdfCheckbox checked label={label} />
              </View>
            ))
          )}
        </View>
      </View>
    </View>
  )
}

/** Tabel "Pelaksanaan asesmen disepakati pada" (Hari/Tanggal, Waktu, TUK). */
function ImplementationTable({ data }: { data: Ak01FormData }) {
  const rows = [
    { label: 'Hari/ Tanggal', value: data.implementationDate },
    { label: 'Waktu', value: data.implementationTime },
    { label: 'TUK', value: data.tuk },
  ]
  return (
    <View style={styles.box}>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text>Pelaksanaan asesmen disepakati pada:</Text>
        </View>
        <View style={{ width: '70%' }}>
          {rows.map((row, index) => (
            <View key={row.label} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
              <View style={[styles.cellLast, { width: '100%' }]}>
                <Text>
                  {row.label} : {row.value}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

/** Tabel 3 pernyataan (role | teks). */
function DeclarationsTable({ data }: { data: Ak01FormData }) {
  return (
    <View style={styles.box}>
      {data.statements.map((item, index) => (
        <View key={index} style={index === data.statements.length - 1 ? styles.rowLast : styles.row}>
          <View style={[styles.cell, { width: '30%' }]}>
            <Text style={styles.bold}>{item.role}</Text>
          </View>
          <View style={[styles.cellLast, { width: '70%' }]}>
            <Text>{item.text}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

/** Tabel tanda tangan 3 kolom (Nama | Tanggal | Tanda Tangan QR). */
function SignatureTable({ signers }: { signers: Ak01Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const asesor = signers.find((signer) => signer.role === 'asesor')
  const rows = [
    { title: 'Nama Asesi:', name: asesi?.name, qrDataUrl: asesi?.qrDataUrl, signLabel: 'Tanda Tangan Asesi:' },
    { title: 'Nama Asesor:', name: asesor?.name, qrDataUrl: asesor?.qrDataUrl, signLabel: 'Tanda Tangan Asesor:' },
  ]
  return (
    <View style={styles.box}>
      {rows.map((row, index) => (
        <View key={row.title} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
          <View style={[styles.cell, { width: '30%', minHeight: 56 }]}>
            <Text>
              {row.title} {row.name ?? ''}
            </Text>
          </View>
          <View style={[styles.cell, { width: '22%', minHeight: 56 }]}>
            <Text>Tanggal:</Text>
          </View>
          <View style={[styles.cellLast, { width: '48%', minHeight: 56 }]}>
            <Text>{row.signLabel}</Text>
            {row.qrDataUrl ? <Image src={row.qrDataUrl} style={{ width: 48, height: 48, marginTop: 3 }} /> : null}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Halaman FR.AK.01 (judul + pengantar + tabel-tabel + ttd). */
export function Ak01PdfSection({ data }: { data: Ak01FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FR.AK-01: PERSETUJUAN ASESMEN DAN KERAHASIAAN</Text>
      </View>

      <Text style={{ marginBottom: 6 }}>{data.intro}</Text>

      <HeaderTable data={data} />
      <EvidenceTable data={data} />
      <ImplementationTable data={data} />
      <DeclarationsTable data={data} />
      <SignatureTable signers={data.signers} />
    </View>
  )
}
