// Dokumen PDF export gabungan: FR.APL.01 (permohonan) + FR.APL.02 (asesmen
// mandiri) dalam satu berkas. Hanya di-load dinamis di sisi klien.

import { Document } from '@react-pdf/renderer'
import type { Apl01FormData } from './-apl01'
import type { Apl02FormData } from './-apl02'
import { Apl01PdfPage } from './apl01-pdf-page'
import { Apl02PdfPage } from './apl02-pdf-page'

/** Dokumen PDF export permohonan (APL-01, opsional + APL-02). */
export function ExportPdfDocument({ apl01, apl02 }: { apl01: Apl01FormData; apl02?: Apl02FormData }) {
  return (
    <Document title={`Export Permohonan ${apl01.code}`} author="Lembaga Sertifikasi Profesi" creator="LSP">
      <Apl01PdfPage data={apl01} />
      {apl02 ? <Apl02PdfPage data={apl02} /> : null}
    </Document>
  )
}
