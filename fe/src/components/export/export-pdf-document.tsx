// Dokumen PDF export gabungan: FR.APL.01 (permohonan) + FR.APL.02 (asesmen
// mandiri) dalam satu berkas, mengalir tanpa pindah halaman paksa. Hanya
// di-load dinamis di sisi klien.

import { Document, Page, View } from '@react-pdf/renderer'
import type { Apl01FormData } from './-apl01'
import type { Apl02FormData } from './-apl02'
import { Apl01PdfSection } from './apl01-pdf-page'
import { Apl02PdfSection } from './apl02-pdf-page'
import { pdfStyles } from './pdf-primitives'

/** Dokumen PDF export permohonan (APL-01, opsional + APL-02). */
export function ExportPdfDocument({ apl01, apl02 }: { apl01: Apl01FormData; apl02?: Apl02FormData }) {
  return (
    <Document title={`Export Permohonan ${apl01.code}`} author="Lembaga Sertifikasi Profesi" creator="LSP">
      <Page size="A4" style={pdfStyles.page}>
        <View style={{ marginBottom: 18 }}>
          <Apl01PdfSection data={apl01} />
        </View>
        {apl02 ? (
          <View style={{ marginBottom: 18 }}>
            <Apl02PdfSection data={apl02} />
          </View>
        ) : null}
      </Page>
    </Document>
  )
}
