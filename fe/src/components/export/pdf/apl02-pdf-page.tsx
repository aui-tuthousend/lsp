// Blok PDF APL-02 (FR.APL.02) — "Asesmen Mandiri". Tata letak mengikuti blanko
// resmi: header skema → panduan asesmen mandiri → rincian bukti pendukung →
// tabel pertanyaan per unit kompetensi → keputusan & tanda tangan → catatan kaki.
// Hanya di-load dinamis di sisi klien.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Apl02FormData, Apl02UnitGroup } from '../models/-apl02'
import { INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 4 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  box: { borderWidth: 0.75, borderColor: INK, marginBottom: 6 },
  // Kolom "Penilaian" (menggabungkan K & BK) pada header dua baris.
  headerGroup: { width: '16%', borderRightWidth: 0.75, borderRightColor: INK },
  question: { fontSize: 8 },
})

/** Tabel header skema: sel pertama membentang dua baris (Judul & Nomor). */
function HeaderTable({ data }: { data: Apl02FormData }) {
  return (
    <View style={styles.box}>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '40%' }]}>
          <Text>Skema Sertifikasi (KKNI/Okupasi/Klaster)</Text>
        </View>
        <View style={{ width: '60%' }}>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '20%' }]}>
              <Text>Judul</Text>
            </View>
            <View style={[styles.cellLast, { width: '80%' }]}>
              <Text>: {data.schemaName}</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '20%' }]}>
              <Text>Nomor</Text>
            </View>
            <View style={[styles.cellLast, { width: '80%' }]}>
              <Text>: {data.schemaCode}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

/** Panduan asesmen mandiri (judul + daftar instruksi). */
function Instructions() {
  return (
    <View style={pdfStyles.section}>
      <Text style={styles.bold}>PANDUAN ASESMEN MANDIRI</Text>
      <View style={{ marginTop: 3 }}>
        <Text>1. Baca setiap pertanyaan di kolom sebelah kiri</Text>
        <Text>2. Beri tanda centang (√) pada kotak jika Anda yakin dapat melakukan tugas yang dijelaskan</Text>
        <Text>
          3. Isi kolom di sebelah kanan dengan mendaftar bukti yang Anda miliki untuk membuktikan bahwa Anda melakukan
          tugas-tugas ini.
        </Text>
      </View>
    </View>
  )
}

/** Tabel "Rincian Bukti Pendukung" — satu baris kosong (template). */
function BuktiTable() {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '8%' }]}>
          <Text style={styles.bold}>No</Text>
        </View>
        <View style={[styles.cell, { width: '52%' }]}>
          <Text style={styles.bold}>Rincian Bukti Pendukung</Text>
        </View>
        <View style={[styles.cell, { width: '20%' }]}>
          <Text style={styles.bold}>Memenuhi Syarat</Text>
        </View>
        <View style={[styles.cellLast, { width: '20%' }]}>
          <Text style={styles.bold}>Tidak Memenuhi Syarat</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '8%' }]}>
          <Text>1</Text>
        </View>
        <View style={[styles.cell, { width: '52%' }]}>
          <Text> </Text>
        </View>
        <View style={[styles.cell, { width: '20%' }]}>
          <PdfCheckbox checked={false} />
        </View>
        <View style={[styles.cellLast, { width: '20%' }]}>
          <PdfCheckbox checked={false} />
        </View>
      </View>
    </View>
  )
}

/** Tabel info unit (Kode & Judul Unit Kompetensi). */
function UnitInfoTable({ group }: { group: Apl02UnitGroup }) {
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Kode Unit Kompetensi</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{group.code}</Text>
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '35%' }]}>
          <Text>Judul Unit Kompetensi</Text>
        </View>
        <View style={[styles.cellLast, { width: '65%' }]}>
          <Text>{group.title}</Text>
        </View>
      </View>
    </View>
  )
}

/** Tabel pertanyaan asesmen mandiri per unit (header dua baris: Penilaian | K | BK). */
function QuestionTable({ group }: { group: Apl02UnitGroup }) {
  return (
    <View style={styles.box}>
      {/* Header dua baris: kolom Penilaian membentang di atas K & BK. */}
      <View style={styles.row}>
        <View style={[styles.cell, { width: '6%' }]}>
          <Text style={styles.bold}>No</Text>
        </View>
        <View style={[styles.cell, { width: '54%' }]}>
          <Text style={styles.bold}>Daftar Pertanyaan (Asesmen Mandiri/Self Assessment) Apakah anda dapat</Text>
        </View>
        <View style={styles.headerGroup}>
          <View style={styles.row}>
            <View style={[styles.cellLast, { width: '100%' }]}>
              <Text style={styles.bold}>Penilaian</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '50%' }]}>
              <Text style={styles.bold}>K</Text>
            </View>
            <View style={[styles.cellLast, { width: '50%' }]}>
              <Text style={styles.bold}>BK</Text>
            </View>
          </View>
        </View>
        <View style={[styles.cellLast, { width: '24%' }]}>
          <Text style={styles.bold}>Bukti-bukti Pendukung*</Text>
        </View>
      </View>

      {group.elements.length === 0 ? (
        <View style={styles.rowLast}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text style={pdfStyles.muted}>—</Text>
          </View>
        </View>
      ) : (
        group.elements.map((element, index) => (
          <View
            key={index}
            style={index === group.elements.length - 1 ? styles.rowLast : styles.row}
          >
            <View style={[styles.cell, { width: '6%' }]}>
              <Text>{index + 1}</Text>
            </View>
            <View style={[styles.cell, { width: '54%' }]}>
              <Text style={styles.question}>{element.title}</Text>
            </View>
            <View style={[styles.cell, { width: '8%', alignItems: 'center' }]}>
              <PdfCheckbox checked={element.isCompetent === true} />
            </View>
            <View style={[styles.cell, { width: '8%', alignItems: 'center' }]}>
              <PdfCheckbox checked={element.isCompetent === false} />
            </View>
            <View style={[styles.cellLast, { width: '24%' }]}>
              <Text> </Text>
            </View>
          </View>
        ))
      )}
    </View>
  )
}

/** Bagian keputusan (rekomendasi asesor) + kolom tanda tangan asesi/asesor. */
function DecisionTable({ data }: { data: Apl02FormData }) {
  return (
    <View style={styles.box}>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '50%' }]}>
          <Text style={styles.bold}>Rekomendasi Untuk Asesi:</Text>
          <View style={{ marginTop: 4 }}>
            <PdfCheckbox checked={data.isRecommended === true} label="Asesmen dapat dapat dilanjutkan" />
            <View style={{ height: 4 }} />
            <PdfCheckbox checked={data.isRecommended === false} label="Asesmen tidak dapat dapat dilanjutkan" />
          </View>
        </View>
        <View style={{ width: '50%' }}>
          <View style={styles.row}>
            <View style={[styles.cellLast, { width: '100%' }]}>
              <Text style={styles.bold}>Asesi :</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text>Nama</Text>
            </View>
            <View style={[styles.cellLast, { width: '55%' }]}>
              <Text>{data.asesiName}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text>Tanda tangan / Tanggal</Text>
            </View>
            <View style={[styles.cellLast, { width: '55%', minHeight: 44 }]}>
              {data.asesiQrDataUrl ? <Image src={data.asesiQrDataUrl} style={{ width: 44, height: 44 }} /> : null}
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cellLast, { width: '100%' }]}>
              <Text style={styles.bold}>Ditinjau Oleh Asesor :</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text>Nama :</Text>
            </View>
            <View style={[styles.cellLast, { width: '55%' }]}>
              <Text>{data.asesorName}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text>No. Reg.</Text>
            </View>
            <View style={[styles.cellLast, { width: '55%' }]}>
              <Text>—</Text>
            </View>
          </View>
          <View style={styles.rowLast}>
            <View style={[styles.cell, { width: '45%' }]}>
              <Text>Tanda tangan / Tanggal</Text>
            </View>
            <View style={[styles.cellLast, { width: '55%', minHeight: 44 }]}>
              {data.asesorQrDataUrl ? <Image src={data.asesorQrDataUrl} style={{ width: 44, height: 44 }} /> : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

/** Blok FR.APL.02 pada dokumen export (mengalir, tanpa pindah halaman). */
export function Apl02PdfSection({ data }: { data: Apl02FormData }) {
  return (
    <View>
      <Text style={[styles.bold, { textAlign: 'center', marginBottom: 6 }]}>FR-APL-02: ASESMEN MANDIRI</Text>
      <HeaderTable data={data} />
      <Instructions />
      <BuktiTable />

      {data.groups.map((group, groupIndex) => (
        <View key={groupIndex} style={{ marginTop: 6 }}>
          <UnitInfoTable group={group} />
          <QuestionTable group={group} />
        </View>
      ))}

      <DecisionTable data={data} />

      <Text style={{ marginTop: 2, fontSize: 7.5 }}>*) Harap ditulis sesuai bukti pendukung yang dilampirkan</Text>
    </View>
  )
}
