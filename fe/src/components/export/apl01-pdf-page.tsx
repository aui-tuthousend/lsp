// Halaman PDF APL-01 (FR.APL.01) — dipakai di dalam dokumen export gabungan.

import { Page, Text, View } from '@react-pdf/renderer'
import type { Apl01FormData } from './-apl01'
import { PdfField, PdfHeader, PdfSection, PdfSignature, pdfStyles } from './pdf-primitives'

/** Halaman FR.APL.01 pada dokumen export. */
export function Apl01PdfPage({ data }: { data: Apl01FormData }) {
  return (
    <Page size="A4" style={pdfStyles.page}>
      <PdfHeader title="FR.APL.01 — PERMOHONAN SERTIFIKASI KOMPETENSI" subtitle="LEMBAGA SERTIFIKASI PROFESI" />

      <View style={pdfStyles.metaRow}>
        <PdfField label="Nomor Permohonan" value={data.code} />
        <PdfField label="Status" value={data.status} />
        <PdfField label="Dibuat" value={data.createdAt} />
        <PdfField label="Diajukan" value={data.submittedAt} />
      </View>

      <PdfSection title="A. DATA PRIBADI ASESI">
        <View style={pdfStyles.grid}>
          <PdfField label="Nama Lengkap" value={data.asesi.fullName} />
          <PdfField label="NIK" value={data.asesi.nik} />
          <PdfField label="Jenis Kelamin" value={data.asesi.gender} />
          <PdfField label="Tempat / Tanggal Lahir" value={data.asesi.birth} />
          <PdfField label="Pendidikan Terakhir" value={data.asesi.education} />
          <PdfField label="Pekerjaan" value={data.asesi.occupation} />
          <PdfField label="Telepon" value={data.asesi.phone} />
          <PdfField label="Kewarganegaraan" value={data.asesi.nationality} />
          <PdfField label="Alamat Domisili" value={data.asesi.address} full />
        </View>
      </PdfSection>

      <PdfSection title="B. DATA SERTIFIKASI">
        <View style={pdfStyles.grid}>
          <PdfField label="Nama Skema" value={data.schemaName} />
          <PdfField label="Nomor Skema" value={data.schemaCode} />
          <PdfField label="Tujuan Asesmen" value={data.purpose} full />
        </View>
      </PdfSection>

      <PdfSection title="C. BUKTI KELENGKAPAN">
        <View style={pdfStyles.tableHeader}>
          <Text style={[pdfStyles.th, { width: '8%' }]}>No</Text>
          <Text style={[pdfStyles.th, { width: '57%' }]}>Dokumen</Text>
          <Text style={[pdfStyles.th, { width: '15%', textAlign: 'center' }]}>Wajib</Text>
          <Text style={[pdfStyles.th, { width: '20%' }]}>Status</Text>
        </View>
        {data.documents.length === 0 ? (
          <Text style={pdfStyles.muted}>Belum ada dokumen.</Text>
        ) : (
          data.documents.map((doc, index) => (
            <View key={`${doc.label}-${index}`} style={pdfStyles.tableRow}>
              <Text style={{ width: '8%' }}>{index + 1}</Text>
              <Text style={{ width: '57%' }}>{doc.label}</Text>
              <Text style={{ width: '15%', textAlign: 'center' }}>{doc.required ? 'Ya' : 'Tidak'}</Text>
              <Text style={{ width: '20%' }}>{doc.uploaded ? doc.status : 'Belum diunggah'}</Text>
            </View>
          ))
        )}
      </PdfSection>

      <PdfSection title="D. JADWAL ASESMEN">
        <View style={pdfStyles.grid}>
          <PdfField label="Metode Pelaksanaan" value={data.schedule.mode} />
          <PdfField label="Tanggal Asesmen" value={data.schedule.date} />
          <PdfField label="Tempat Uji Kompetensi (TUK)" value={data.schedule.tuk} full />
        </View>
      </PdfSection>

      <View style={pdfStyles.footer}>
        <PdfSignature role="Asesi," name={data.asesi.fullName} signatureUrl={data.signatureUrl} />
      </View>
    </Page>
  )
}
