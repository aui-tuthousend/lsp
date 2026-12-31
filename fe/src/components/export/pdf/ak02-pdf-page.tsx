// Bagian PDF FR.AK.02 — "Rekaman Asesmen Kompetensi".
// Tata letak mengikuti blanko resmi: judul + catatan, header skema, matriks unit
// × metode bukti (header metode diputar 90°), rekomendasi/tindak lanjut/komentar,
// lalu tabel tanda tangan asesi & asesor (dengan QR verifikasi bila ada).
// Hanya di-load dinamis di sisi klien.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Ak02FormData, Ak02Signer } from '../models/-ak02'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

/** Tinggi sel header metode — ruang untuk teks yang diputar 90°. */
const METHOD_HEAD_HEIGHT = 100

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 4 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  small: { fontSize: 7.5, color: '#334155' },
  // Sel header metode: tinggi tetap, teks diputar -90° agar terbaca vertikal.
  methodHead: {
    height: METHOD_HEAD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodHeadText: {
    width: METHOD_HEAD_HEIGHT,
    transform: 'rotate(-90deg)',
    textAlign: 'center',
    fontSize: 6.5,
  },
  rekomendasi: { flexDirection: 'row', alignItems: 'center' },
  rekomendasiGap: { width: 16 },
})

/** Tabel header skema (Skema/Judul/Nomor, TUK, Asesor, Asesi, Tanggal Asesmen). */
function HeaderTable({ data }: { data: Ak02FormData }) {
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

/** Matriks unit × metode bukti + rekomendasi/tindak lanjut/komentar. */
function MatrixTable({ data }: { data: Ak02FormData }) {
  const hasMethods = data.methods.length > 0
  const unitWidth = hasMethods ? '40%' : '100%'
  const methodWidth = hasMethods ? `${60 / data.methods.length}%` : '0%'
  const lastMethodIndex = data.methods.length - 1

  return (
    <View style={styles.box}>
      {/* Header kolom: Unit Kompetensi + satu kolom per metode (diputar). */}
      <View style={styles.row}>
        <View style={[hasMethods ? styles.cell : styles.cellLast, { width: unitWidth }]}>
          <Text style={styles.bold}>Unit Kompetensi</Text>
        </View>
        {data.methods.map((method, index) => (
          <View
            key={method.id}
            style={[index === lastMethodIndex ? styles.cellLast : styles.cell, styles.methodHead, { width: methodWidth }]}
          >
            <Text style={styles.methodHeadText}>{method.name}</Text>
          </View>
        ))}
      </View>

      {/* Baris unit: kode + judul + centang per metode. */}
      {data.units.length === 0 ? (
        <View style={styles.row}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text style={pdfStyles.muted}>—</Text>
          </View>
        </View>
      ) : (
        data.units.map((unit) => (
          <View key={unit.code} style={styles.row}>
            <View style={[hasMethods ? styles.cell : styles.cellLast, { width: unitWidth }]}>
              <Text style={styles.small}>{unit.code}</Text>
              <Text>{unit.title}</Text>
            </View>
            {data.methods.map((method, index) => (
              <View
                key={method.id}
                style={[
                  index === lastMethodIndex ? styles.cellLast : styles.cell,
                  { width: methodWidth, alignItems: 'center' },
                ]}
              >
                <PdfCheckbox checked={unit.methods.includes(method.id)} />
              </View>
            ))}
          </View>
        ))
      )}

      {/* Rekomendasi hasil asesmen (baris lebar). */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text style={styles.bold}>Rekomendasi hasil asesmen</Text>
        </View>
        <View style={[styles.cellLast, styles.rekomendasi, { width: '70%' }]}>
          <PdfCheckbox checked={data.isRecommended === true} label="Kompeten" />
          <View style={styles.rekomendasiGap} />
          <PdfCheckbox checked={data.isRecommended === false} label="Belum kompeten" />
        </View>
      </View>

      {/* Tindak lanjut yang dibutuhkan (baris lebar). */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text style={styles.bold}>Tindak lanjut yang dibutuhkan</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%' }]}>
          {data.followUp.trim() ? (
            <Text>{data.followUp}</Text>
          ) : (
            <Text style={pdfStyles.muted}>
              (Masukkan pekerjaan tambahan dan asesmen yang diperlukan untuk mencapai kompetensi)
            </Text>
          )}
        </View>
      </View>

      {/* Komentar/ Observasi oleh asesor (baris lebar). */}
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '30%' }]}>
          <Text style={styles.bold}>Komentar/ Observasi oleh asesor</Text>
        </View>
        <View style={[styles.cellLast, { width: '70%', minHeight: 24 }]}>
          <Text>{data.comment.trim() ? data.comment : ' '}</Text>
        </View>
      </View>
    </View>
  )
}

/** Tabel tanda tangan 2 kolom (Asesi & Asesor) dengan QR verifikasi bila ada. */
function SignatureTable({ signers }: { signers: Ak02Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const asesor = signers.find((signer) => signer.role === 'asesor')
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
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Tanda tangan dan Tanggal</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%', minHeight: 56 }]}>
          <Text>: </Text>
          {asesi?.qrDataUrl ? <Image src={asesi.qrDataUrl} style={{ width: 48, height: 48, marginTop: 3 }} /> : null}
        </View>
      </View>

      <View style={styles.row}>
        <View style={[styles.cellLast, { width: '100%' }]}>
          <Text style={styles.bold}>Asesor :</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Nama</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>: {asesor?.name ?? ''}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>No. Reg</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>: —</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Tanda tangan dan Tanggal</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%', minHeight: 56 }]}>
          <Text>: </Text>
          {asesor?.qrDataUrl ? <Image src={asesor.qrDataUrl} style={{ width: 48, height: 48, marginTop: 3 }} /> : null}
        </View>
      </View>
    </View>
  )
}

/** Halaman FR.AK.02 (judul + catatan + header + matriks + ttd). */
export function Ak02PdfSection({ data }: { data: Ak02FormData }) {
  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FR.AK.02: REKAMAN ASESMEN KOMPETENSI</Text>
      </View>

      <HeaderTable data={data} />

      <Text style={{ marginBottom: 4 }}>
        Beri tanda centang (√) di kolom yang sesuai untuk mencerminkan bukti yang sesuai untuk setiap Unit Kompetensi.
      </Text>

      <MatrixTable data={data} />
      <SignatureTable signers={data.signers} />
    </View>
  )
}
