// Dokumen PDF export Pra-Asesmen gabungan: FR.APL.01 + FR.APL.02 + seluruh
// dokumen pra-asesmen (AK.07/AK.04/AK.01/MAPA.01–02/AK.02/AK.03) dalam satu
// berkas. Hanya di-load dinamis di sisi klien.

import { Document } from '@react-pdf/renderer'
import type { Apl01FormData } from './-apl01'
import type { Apl02FormData } from './-apl02'
import type { PraSectionData } from './-pra-sections'
import { Apl01PdfPage } from './apl01-pdf-page'
import { Apl02PdfPage } from './apl02-pdf-page'
import { PraSectionPdfPage } from './pra-section-pdf-page'

/** Dokumen PDF export pra-asesmen (APL-01/02 opsional + seluruh bagian pra-asesmen). */
export function ExportPraAsesmenDocument({
  apl01,
  apl02,
  sections,
}: {
  apl01?: Apl01FormData
  apl02?: Apl02FormData
  sections: PraSectionData[]
}) {
  return (
    <Document title="Export Pra-Asesmen" author="Lembaga Sertifikasi Profesi" creator="LSP">
      {apl01 ? <Apl01PdfPage data={apl01} /> : null}
      {apl02 ? <Apl02PdfPage data={apl02} /> : null}
      {sections.map((section) => (
        <PraSectionPdfPage key={section.key} data={section} />
      ))}
    </Document>
  )
}
