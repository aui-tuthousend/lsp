// Bagian PDF FR.AK.07 — "Ceklis Penyesuaian yang Wajar dan Beralasan".
// Terbagi dua halaman sesuai blanko resmi:
//  - Ak07PdfSection        → header + panduan + potensi asesi + Bagian A.
//  - Ak07LampiranPdfSection → Bagian B + hasil penyesuaian + blok tanda tangan
//                             (ditempatkan terpisah sebagai Lampiran 2).
//
// Tata letak presisi (tabel bergaris penuh, satuan pt). Hanya di-load dinamis
// di sisi klien (lihat export-pra-asesmen-dialog).

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ak07BagianARow, Ak07BagianBRow, Ak07FormData, Ak07Signer } from '../models/-ak07'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 3 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 3 },
  bold: { fontFamily: 'Helvetica-Bold' },
  center: { textAlign: 'center' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  sectionTitle: { fontFamily: 'Helvetica-Bold', marginTop: 8, marginBottom: 3 },
  bullet: { flexDirection: 'row', marginBottom: 2 },
  bulletDot: { width: 10 },
  small: { fontSize: 8 },
  signCell: { paddingVertical: 3, paddingHorizontal: 3, minHeight: 56 },
})

/** Tabel header info (Nama Sertifikasi/Nomor, TUK, Asesor, Asesi, Tanggal). */
function HeaderTable({ data }: { data: Ak07FormData }) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Nama Sertifikasi (Skema/Okupasi/Klaster)</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%', flexDirection: 'row' }]}>
          <Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{data.schemaName}</Text>
          <Text>Nomor : {data.schemaCode}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>TUK</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{data.tuk}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Nama Asesor</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{data.asesorName}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Nama Asesi</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{data.asesiName}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Tanggal</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{data.date}</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text style={styles.small}>*CoretYangTidakPerlu</Text>
        </View>
      </View>
    </View>
  )
}

/** Tabel "Potensi Asesi" (opsi + status terpilih). */
function PotensiTable({ data }: { data: Ak07FormData }) {
  return (
    <View style={styles.box}>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '22%' }]}>
          <Text>Potensi Asesi</Text>
        </View>
        <View style={[styles.cellLast, { width: '78%' }]}>
          {data.potensi.length === 0 ? (
            <Text style={pdfStyles.muted}>—</Text>
          ) : (
            data.potensi.map((item, index) => (
              <View key={index} style={{ marginBottom: 2 }}>
                <PdfCheckbox checked={item.checked} label={item.label} />
              </View>
            ))
          )}
        </View>
      </View>
    </View>
  )
}

/** Tabel Bagian A — karakteristik asesi + Ya/Tidak + keterangan. */
function BagianATable({ rows }: { rows: Ak07BagianARow[] }) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cell, styles.center, { width: '6%' }]}>
          <Text style={styles.bold}>No</Text>
        </View>
        <View style={[styles.cell, { width: '42%' }]}>
          <Text style={styles.bold}>Mengidentifikasi Kebutuhan dan Karakteristik Asesi</Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '18%' }]}>
          <Text style={styles.bold}>Diperlukan Penyesuaian?</Text>
        </View>
        <View style={[styles.cellLast, styles.center, { width: '34%' }]}>
          <Text style={styles.bold}>Keterangan</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '6%' }]}>
          <Text> </Text>
        </View>
        <View style={[styles.cell, { width: '42%' }]}>
          <Text> </Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '9%' }]}>
          <Text style={styles.bold}>Ya</Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '9%' }]}>
          <Text style={styles.bold}>Tidak</Text>
        </View>
        <View style={[styles.cellLast, { width: '34%' }]}>
          <Text> </Text>
        </View>
      </View>
      {rows.length === 0 ? (
        <View style={styles.rowLast}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text style={pdfStyles.muted}>—</Text>
          </View>
        </View>
      ) : (
        rows.map((row, rowIndex) => {
          // Tiap opsi = satu sub-baris berbatas sendiri; kolom kiri menyatu penuh.
          const options: ({ label: string; checked: boolean } | null)[] =
            row.keterangan.length > 0 ? row.keterangan : [null]
          return (
            <View key={row.no} style={rowIndex === rows.length - 1 ? styles.rowLast : styles.row}>
              <View style={[styles.cell, styles.center, { width: '6%' }]}>
                <Text>{row.no}</Text>
              </View>
              <View style={[styles.cell, { width: '42%' }]}>
                <Text>{row.characteristic}</Text>
              </View>
              <View style={[styles.cell, { width: '9%', alignItems: 'center' }]}>
                <PdfCheckbox checked={row.isRequired === true} />
              </View>
              <View style={[styles.cell, { width: '9%', alignItems: 'center' }]}>
                <PdfCheckbox checked={row.isRequired === false} />
              </View>
              <View style={[styles.cellLast, { width: '34%', paddingVertical: 0, paddingHorizontal: 0 }]}>
                {options.map((item, optionIndex) => (
                  <View
                    key={optionIndex}
                    style={{
                      paddingVertical: 3,
                      paddingHorizontal: 3,
                      borderBottomWidth: optionIndex < options.length - 1 ? 0.75 : 0,
                      borderBottomColor: INK,
                    }}
                  >
                    {item ? <PdfCheckbox checked={item.checked} label={item.label} /> : <Text>—</Text>}
                  </View>
                ))}
              </View>
            </View>
          )
        })
      )}
    </View>
  )
}

/** Tabel Bagian B — rekaman rencana asesmen + Ya/Tidak + keputusan penyesuaian. */
function BagianBTable({ rows }: { rows: Ak07BagianBRow[] }) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '42%' }]}>
          <Text style={styles.bold}>Rekam Rencana Asesmen</Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '8%' }]}>
          <Text style={styles.bold}>Ya**</Text>
        </View>
        <View style={[styles.cell, styles.center, { width: '8%' }]}>
          <Text style={styles.bold}>Tidak**</Text>
        </View>
        <View style={[styles.cellLast, { width: '42%' }]}>
          <Text style={styles.bold}>Keputusan Penyesuaian***</Text>
        </View>
      </View>
      {rows.map((row, index) => (
        <View key={row.no} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
          <View style={[styles.cell, { width: '42%' }]}>
            <Text>
              {row.no}. {row.question}
            </Text>
          </View>
          <View style={[styles.cell, { width: '8%', alignItems: 'center' }]}>
            <PdfCheckbox checked={row.answer === true} />
          </View>
          <View style={[styles.cell, { width: '8%', alignItems: 'center' }]}>
            <PdfCheckbox checked={row.answer === false} />
          </View>
          <View style={[styles.cellLast, { width: '42%' }]}>
            {row.keputusan.map((item, itemIndex) => (
              <Text key={itemIndex} style={{ marginBottom: 2 }}>
                {item.label}: {item.value}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Blok "Hasil penyesuaian ... disepakati menggunakan" (bernomor). */
function HasilList({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={styles.bold}>Hasil penyesuaian yang wajar dan beralasan disepakati menggunakan:</Text>
      {items.map((item, index) => (
        <View key={item.label} style={{ flexDirection: 'row', marginTop: 2 }}>
          <Text style={{ width: 16 }}>{index + 1})</Text>
          <Text>
            {item.label}: {item.value}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** Blok tanda tangan 2×2 (asesor & asesi) dengan QR verifikasi bila ada. */
function SignatureTable({ signers }: { signers: Ak07Signer[] }) {
  const asesor = signers.find((signer) => signer.role === 'asesor')
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const rows: { title: string; name?: string; qrDataUrl?: string }[] = [
    { title: 'Nama Asesor', name: asesor?.name, qrDataUrl: asesor?.qrDataUrl },
    { title: 'Nama Asesi', name: asesi?.name, qrDataUrl: asesi?.qrDataUrl },
  ]
  return (
    <View style={[styles.box, { marginTop: 12 }]}>
      {rows.map((row, index) => (
        <View key={row.title} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
          <View style={[styles.signCell, { width: '50%', borderRightWidth: 0.75, borderRightColor: INK }]}>
            <Text>
              {row.title} : {row.name ?? ''}
            </Text>
          </View>
          <View style={[styles.signCell, { width: '50%' }]}>
            <Text>Tanggal dan Tanda Tangan {index === 0 ? 'Asesor' : 'Asesi'} :</Text>
            {row.qrDataUrl ? (
              <Image src={row.qrDataUrl} style={{ width: 48, height: 48, marginTop: 3 }} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Halaman AK.07 — header + panduan + potensi asesi + Bagian A. */
export function Ak07PdfSection({ data }: { data: Ak07FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FR.AK.07. CEKLIS PENYESUAIAN YANG WAJAR DAN BERALASAN</Text>
      </View>

      <HeaderTable data={data} />

      <Text style={styles.sectionTitle}>PANDUAN BAGI ASESOR</Text>
      {data.panduan.map((text, index) => (
        <View key={index} style={styles.bullet}>
          <Text style={styles.bulletDot}>•</Text>
          <Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{text}</Text>
        </View>
      ))}

      <Text style={[styles.sectionTitle, { marginTop: 10 }]}>Potensi Asesi</Text>
      <PotensiTable data={data} />

      <Text style={[styles.sectionTitle, { marginTop: 10 }]}>
        Bagian A. Penyesuaian sesuai karakteristik asesi
      </Text>
      <BagianATable rows={data.bagianA} />
    </View>
  )
}

/** Lampiran 2 — Bagian B + hasil penyesuaian + blok tanda tangan. */
export function Ak07LampiranPdfSection({ data }: { data: Ak07FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={[pdfStyles.docSubtitle, { fontSize: 9 }]}>
          Bagian B. Penyesuaian rencana asesmen sesuai acuan pembanding, potensi asesi dan konteks asesi.
        </Text>
      </View>

      <BagianBTable rows={data.bagianB} />
      <HasilList items={data.hasil} />
      <SignatureTable signers={data.signers} />
    </View>
  )
}
