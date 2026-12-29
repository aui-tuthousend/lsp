// Blok PDF APL-02 (FR.APL.02) — dipakai di dalam dokumen export gabungan.
// Gaya tabel diseragamkan ke template resmi (bergaris penuh) via DataTable.

import { Text, View } from '@react-pdf/renderer'
import type { Apl02FormData } from '../models/-apl02'
import { DataTable, PdfField, PdfHeader, PdfSection, PdfSignature, pdfStyles } from './pdf-primitives'

/** Blok FR.APL.02 pada dokumen export (mengalir, tanpa pindah halaman). */
export function Apl02PdfSection({ data }: { data: Apl02FormData }) {
  return (
    <View>
      <PdfHeader title="FR.APL.02 — ASESMEN MANDIRI" subtitle="LEMBAGA SERTIFIKASI PROFESI" />

      <View style={pdfStyles.grid}>
        <PdfField label="Nomor Asesmen" value={data.code} />
        <PdfField label="Status" value={data.status} />
        <PdfField label="Nama Skema" value={data.schemaName} />
        <PdfField label="Nomor Skema" value={data.schemaCode} />
        <PdfField label="Diajukan" value={data.submittedAt} full />
      </View>

      <PdfSection title="PERNYATAAN KOMPETENSI PER UNIT">
        {data.units.length === 0 ? (
          <Text style={pdfStyles.muted}>Belum ada unit kompetensi.</Text>
        ) : (
          <DataTable
            columns={['Kode', 'Judul Unit', 'Jawaban', 'Bukti']}
            rows={data.units.map((unit) => [unit.code, unit.title, unit.answer, unit.evidence])}
            widths={['14%', '46%', '22%', '18%']}
          />
        )}
      </PdfSection>

      <PdfSection title="PENILAIAN ASESOR">
        <View style={pdfStyles.grid}>
          <PdfField label="Rekomendasi" value={data.recommendation} />
          <PdfField label="Catatan Asesor" value={data.asesorNote} full />
        </View>
      </PdfSection>

      <View style={[pdfStyles.footer, { justifyContent: 'space-between' }]}>
        <PdfSignature role="Asesi," name={data.asesiName} qrDataUrl={data.asesiQrDataUrl} />
        <PdfSignature role="Asesor," name={data.asesorName} qrDataUrl={data.asesorQrDataUrl} />
      </View>
    </View>
  )
}
