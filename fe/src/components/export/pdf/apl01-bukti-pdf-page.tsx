// Lampiran FR.APL.01 (Halaman 3): "Daftar Unit Kompetensi" + "Bagian 3 : Bukti
// Kelengkapan Pemohon" (3.1 Bukti Persyaratan Dasar, 3.2 Bukti Administrasi,
// Rekomendasi, Catatan). Disisipkan setelah APL-01 dan sebelum APL-02.
//
// Hanya di-load dinamis di sisi klien (lihat export-*-dialog).

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Apl01BuktiData, Apl01EvidenceRow, Apl01RekomendasiData, Apl01UnitRow } from '../models/-apl01-bukti'
import { FormTable, INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

/** Lebar kolom tabel unit kompetensi. */
const UNIT_COLS = { no: '7%', code: '24%', title: '54%', standard: '15%' }

/** Lebar kolom tabel bukti kelengkapan. */
const EVIDENCE_COLS = { no: '6%', label: '43%', memenuhi: '17%', tidak: '18%', none: '16%' }

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: INK },
  rowLast: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderRightColor: INK, paddingVertical: 3, paddingHorizontal: 3 },
  cellLast: { paddingVertical: 3, paddingHorizontal: 3 },
  center: { textAlign: 'center' },
  bold: { fontFamily: 'Helvetica-Bold' },
  checkCell: { alignItems: 'center' },
})

/** Tabel "Daftar Unit Kompetensi". */
function UnitsTable({ units }: { units: Apl01UnitRow[] }) {
  return (
    <FormTable>
      <View style={styles.row}>
        <View style={[styles.cell, { width: UNIT_COLS.no }]}>
          <Text style={styles.center}>No</Text>
        </View>
        <View style={[styles.cell, { width: UNIT_COLS.code }]}>
          <Text style={styles.center}>Kode Unit</Text>
        </View>
        <View style={[styles.cell, { width: UNIT_COLS.title }]}>
          <Text style={styles.center}>Judul Unit Kompetensi</Text>
        </View>
        <View style={[styles.cellLast, { width: UNIT_COLS.standard }]}>
          <Text style={styles.center}>Jenis Standar</Text>
        </View>
      </View>
      {units.length === 0 ? (
        <View style={styles.rowLast}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text>—</Text>
          </View>
        </View>
      ) : (
        units.map((unit, index) => (
          <View key={unit.no} style={index === units.length - 1 ? styles.rowLast : styles.row}>
            <View style={[styles.cell, { width: UNIT_COLS.no }]}>
              <Text>{unit.no}</Text>
            </View>
            <View style={[styles.cell, { width: UNIT_COLS.code }]}>
              <Text>{unit.code}</Text>
            </View>
            <View style={[styles.cell, { width: UNIT_COLS.title }]}>
              <Text>{unit.title}</Text>
            </View>
            <View style={[styles.cellLast, { width: UNIT_COLS.standard }]}>
              <Text>{unit.standard}</Text>
            </View>
          </View>
        ))
      )}
    </FormTable>
  )
}

/** Tabel bukti kelengkapan (3.1 / 3.2). */
function EvidenceTable({ rows }: { rows: Apl01EvidenceRow[] }) {
  return (
    <FormTable>
      <View style={styles.row}>
        <View style={[styles.cell, { width: EVIDENCE_COLS.no }]}>
          <Text style={styles.center}>No</Text>
        </View>
        <View style={[styles.cell, { width: EVIDENCE_COLS.label }]}>
          <Text style={styles.center}>Bukti Persyaratan</Text>
        </View>
        <View style={[styles.cell, { width: EVIDENCE_COLS.memenuhi }]}>
          <Text style={styles.center}>Memenuhi Syarat</Text>
        </View>
        <View style={[styles.cell, { width: EVIDENCE_COLS.tidak }]}>
          <Text style={styles.center}>Tidak Memenuhi Syarat</Text>
        </View>
        <View style={[styles.cellLast, { width: EVIDENCE_COLS.none }]}>
          <Text style={styles.center}>Tidak ada</Text>
        </View>
      </View>
      {rows.length === 0 ? (
        <View style={styles.rowLast}>
          <View style={[styles.cellLast, { width: '100%' }]}>
            <Text>—</Text>
          </View>
        </View>
      ) : (
        rows.map((row, index) => (
          <View key={row.no} style={index === rows.length - 1 ? styles.rowLast : styles.row}>
            <View style={[styles.cell, { width: EVIDENCE_COLS.no }]}>
              <Text>{row.no}</Text>
            </View>
            <View style={[styles.cell, { width: EVIDENCE_COLS.label }]}>
              <Text>{row.label}</Text>
            </View>
            <View style={[styles.cell, styles.checkCell, { width: EVIDENCE_COLS.memenuhi }]}>
              <PdfCheckbox checked={row.status === 'memenuhi'} />
            </View>
            <View style={[styles.cell, styles.checkCell, { width: EVIDENCE_COLS.tidak }]}>
              <PdfCheckbox checked={row.status === 'tidak_memenuhi'} />
            </View>
            <View style={[styles.cellLast, styles.checkCell, { width: EVIDENCE_COLS.none }]}>
              <PdfCheckbox checked={row.status === 'tidak_ada'} />
            </View>
          </View>
        ))
      )}
    </FormTable>
  )
}

/** Blok tanda tangan bertajuk (judul + baris field; baris ttd bisa berisi QR). */
function SignBlock({
  title,
  fields,
}: {
  title: string
  fields: { label: string; value?: string; qrDataUrl?: string }[]
}) {
  return (
    <View>
      <View
        style={{
          borderBottomWidth: 0.75,
          borderBottomColor: INK,
          paddingVertical: 3,
          paddingHorizontal: 4,
          alignItems: 'center',
        }}
      >
        <Text style={styles.bold}>{title}</Text>
      </View>
      {fields.map((field, index) => (
        <View
          key={field.label}
          style={{
            borderBottomWidth: index === fields.length - 1 ? 0 : 0.75,
            borderBottomColor: INK,
            paddingVertical: 3,
            paddingHorizontal: 4,
            minHeight: 15,
          }}
        >
          <Text>
            {field.label}:{field.value ? ` ${field.value}` : ''}
          </Text>
          {field.qrDataUrl ? (
            <View style={{ marginTop: 3, alignItems: 'center' }}>
              <Image src={field.qrDataUrl} style={{ width: 48, height: 48 }} />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  )
}

/** Blok "Rekomendasi" + "Catatan" beserta kolom tanda tangan. */
function RekomendasiBlock({ data }: { data: Apl01RekomendasiData }) {
  return (
    <View style={{ marginTop: 12, borderWidth: 0.75, borderColor: INK }}>
      <View style={styles.row}>
        <View style={[styles.cell, { width: '55%' }]}>
          <Text style={styles.bold}>Rekomendasi:</Text>
          <Text style={{ marginTop: 2 }}>Berdasarkan ketentuan persyaratan dasar pemohon, maka pemohon:</Text>
          <View style={{ marginTop: 4 }}>
            <PdfCheckbox checked={data.decision === 'diterima'} label="Diterima sebagai peserta" />
          </View>
          <View style={{ marginTop: 2 }}>
            <PdfCheckbox checked={data.decision === 'tidak_diterima'} label="Tidak diterima sebagai peserta" />
          </View>
        </View>
        <View style={[styles.cellLast, { width: '45%', padding: 0 }]}>
          <SignBlock
            title="Pemohon Sertifikasi"
            fields={[
              { label: 'Nama', value: data.pemohonName },
              { label: 'Tanggal', value: data.pemohonDate },
              { label: 'Tanda Tangan', qrDataUrl: data.pemohonQrDataUrl },
            ]}
          />
        </View>
      </View>
      <View style={styles.rowLast}>
        <View style={[styles.cell, { width: '55%', minHeight: 90 }]}>
          <Text style={styles.bold}>Catatan:</Text>
          {data.note ? <Text style={{ marginTop: 2 }}>{data.note}</Text> : null}
        </View>
        <View style={[styles.cellLast, { width: '45%', padding: 0 }]}>
          <SignBlock
            title="LSP PP POLRI"
            fields={[{ label: 'Nama' }, { label: 'No. Register' }, { label: 'Tanggal' }, { label: 'Tanda Tangan' }]}
          />
        </View>
      </View>
    </View>
  )
}

/** Lampiran APL-01: Daftar Unit Kompetensi + Bagian 3 Bukti Kelengkapan Pemohon. */
export function Apl01BuktiPdfSection({ data }: { data: Apl01BuktiData }) {
  return (
    <View>
      <Text style={styles.bold}>Daftar Unit Kompetensi:</Text>
      <View style={{ marginTop: 4 }}>
        <UnitsTable units={data.units} />
      </View>

      <Text style={pdfStyles.bagianTitle}>Bagian 3 : Bukti Kelengkapan Pemohon</Text>

      <Text style={pdfStyles.subTitle}>3.1 Bukti Persyaratan Dasar</Text>
      <EvidenceTable rows={data.persyaratanDasar} />

      <Text style={pdfStyles.subTitle}>3.2 Bukti Administrasi</Text>
      <EvidenceTable rows={data.administrasi} />

      <RekomendasiBlock data={data.rekomendasi} />
    </View>
  )
}
