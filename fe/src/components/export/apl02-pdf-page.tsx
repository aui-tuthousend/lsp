// Blok PDF APL-02 (FR.APL.02) — dipakai di dalam dokumen export gabungan.

import { Text, View } from '@react-pdf/renderer'
import type { Apl02FormData } from './-apl02'
import { PdfField, PdfHeader, PdfSection, PdfSignature, pdfStyles } from './pdf-primitives'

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
        <View style={pdfStyles.tableHeader}>
          <Text style={[pdfStyles.th, { width: '14%' }]}>Kode</Text>
          <Text style={[pdfStyles.th, { width: '46%' }]}>Judul Unit</Text>
          <Text style={[pdfStyles.th, { width: '22%' }]}>Jawaban</Text>
          <Text style={[pdfStyles.th, { width: '18%' }]}>Bukti</Text>
        </View>
        {data.units.length === 0 ? (
          <Text style={pdfStyles.muted}>Belum ada unit kompetensi.</Text>
        ) : (
          data.units.map((unit, index) => (
            <View key={`${unit.code}-${index}`} style={pdfStyles.tableRow}>
              <Text style={{ width: '14%' }}>{unit.code}</Text>
              <Text style={{ width: '46%' }}>{unit.title}</Text>
              <Text style={{ width: '22%' }}>{unit.answer}</Text>
              <Text style={{ width: '18%' }}>{unit.evidence}</Text>
            </View>
          ))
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
