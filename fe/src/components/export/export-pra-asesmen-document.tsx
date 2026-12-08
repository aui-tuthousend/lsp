// Dokumen PDF export Pra-Asesmen gabungan: FR.APL.01 + FR.APL.02 + seluruh
// dokumen pra-asesmen (AK.07/AK.04/AK.01/MAPA.01–02/AK.02/AK.03) dalam satu
// berkas. Seluruh bagian mengalir berurutan tanpa pindah halaman paksa
// (satu <Page> dengan paginasi otomatis). Hanya di-load dinamis di sisi klien.

import { Document, Page, View } from '@react-pdf/renderer'
import type { Apl01FormData } from './-apl01'
import type { Apl02FormData } from './-apl02'
import type { PraSectionData } from './-pra-sections'
import { Apl01PdfSection } from './apl01-pdf-page'
import { Apl02PdfSection } from './apl02-pdf-page'
import { PraSectionPdfSection } from './pra-section-pdf-page'
import { pdfStyles } from './pdf-primitives'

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
      <Page size="A4" style={pdfStyles.page}>
        {apl01 ? (
          <View style={{ marginBottom: 18 }}>
            <Apl01PdfSection data={apl01} />
          </View>
        ) : null}
        {apl02 ? (
          <View style={{ marginBottom: 18 }}>
            <Apl02PdfSection data={apl02} />
          </View>
        ) : null}
        {sections.map((section) => (
          <View key={section.key} style={{ marginBottom: 18 }}>
            <PraSectionPdfSection data={section} />
          </View>
        ))}
      </Page>
    </Document>
  )
}
