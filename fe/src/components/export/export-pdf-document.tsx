// Dokumen PDF export permohonan: FR.APL.01 (permohonan) + FR.APL.02 (asesmen
// mandiri). Perombakan bertahap (lihat docs/PDF_EXPORT_OVERHAUL.md):
//  - Halaman 1: Daftar Periksa Kelengkapan Dokumen Asesi (deterministik).
//  - Halaman 2: Formulir Permohonan / FR.APL.01 (deterministik).
//  - Halaman berikutnya: FR.APL.02 (bila ada).
//
// Hanya di-load dinamis di sisi klien (lihat export-application-dialog).

import { Document, Page } from '@react-pdf/renderer'
import type { Apl01FormData } from './models/-apl01'
import type { Apl01BuktiData } from './models/-apl01-bukti'
import type { Apl02FormData } from './models/-apl02'
import type { ChecklistInstrument, ChecklistStatuses } from './models/-checklist'
import { Apl01BuktiPdfSection } from './pdf/apl01-bukti-pdf-page'
import { Apl01PdfSection } from './pdf/apl01-pdf-page'
import { Apl02PdfSection } from './pdf/apl02-pdf-page'
import { ChecklistPdfPage } from './pdf/checklist-pdf-page'
import { pdfStyles } from './pdf/pdf-primitives'

/** Dokumen PDF export permohonan (daftar periksa + APL-01, opsional + APL-02). */
export function ExportPdfDocument({
  apl01,
  apl02,
  buktiData,
  checklistStatuses,
  checklistInstruments,
  checklistDate,
  checklistAsesorName,
}: {
  apl01: Apl01FormData
  apl02?: Apl02FormData
  buktiData?: Apl01BuktiData
  checklistStatuses?: ChecklistStatuses
  checklistInstruments?: ChecklistInstrument[]
  checklistDate?: string
  checklistAsesorName?: string
}) {
  return (
    <Document title={`Export Permohonan ${apl01.code}`} author="Lembaga Sertifikasi Profesi" creator="LSP">
      {/* Halaman 1 — Daftar Periksa Kelengkapan Dokumen Asesi. */}
      <Page size="A4" style={pdfStyles.page}>
        <ChecklistPdfPage
          schemaName={apl01.schemaName}
          statuses={checklistStatuses}
          instruments={checklistInstruments}
          dateText={checklistDate}
          asesorName={checklistAsesorName}
        />
      </Page>

      {/* Halaman 2 — Formulir Permohonan (FR.APL.01). */}
      <Page size="A4" style={pdfStyles.page}>
        <Apl01PdfSection data={apl01} />
      </Page>

      {/* Halaman 3 — Daftar Unit Kompetensi + Bukti Kelengkapan Pemohon. */}
      {buktiData ? (
        <Page size="A4" style={pdfStyles.page}>
          <Apl01BuktiPdfSection data={buktiData} />
        </Page>
      ) : null}

      {/* Halaman berikutnya — FR.APL.02 (bila ada). */}
      {apl02 ? (
        <Page size="A4" style={pdfStyles.page}>
          <Apl02PdfSection data={apl02} />
        </Page>
      ) : null}
    </Document>
  )
}
