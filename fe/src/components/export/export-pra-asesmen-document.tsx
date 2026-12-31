// Dokumen PDF export Pra-Asesmen gabungan. Perombakan bertahap (lihat
// docs/PDF_EXPORT_OVERHAUL.md):
//  - Halaman 1: Daftar Periksa Kelengkapan Dokumen Asesi (deterministik).
//  - Halaman 2: Formulir Permohonan / FR.APL.01 (deterministik).
//  - Halaman berikutnya: FR.APL.02 + seluruh dokumen pra-asesmen
//    (AK.07/AK.04/AK.01/MAPA.01–02/AK.02/AK.03) mengalir dengan paginasi otomatis.
//  - AK.02 & AK.03 dirender sebagai halaman tersendiri (masing-masing mulai di
//    halaman baru, tanpa footer MUK).
//
// Halaman 1 & 2 memakai <Page> terpisah agar posisi elemen TIDAK bergeser antar
// render (syarat konsistensi hasil ekspor). Hanya di-load dinamis di sisi klien.

import { Document, Page, Text, View } from '@react-pdf/renderer'
import type { Apl01FormData } from './models/-apl01'
import type { Apl01BuktiData } from './models/-apl01-bukti'
import type { Apl02FormData } from './models/-apl02'
import type { Ak07FormData } from './models/-ak07'
import type { Ak04FormData } from './models/-ak04'
import type { Ak01FormData } from './models/-ak01'
import type { Ak02FormData } from './models/-ak02'
import type { Ak03FormData } from './models/-ak03'
import type { ChecklistInstrument, ChecklistStatuses } from './models/-checklist'
import type { PraSectionData, PraSectionKey } from './models/-pra-sections'
import { Apl01BuktiPdfSection } from './pdf/apl01-bukti-pdf-page'
import { Apl01PdfSection } from './pdf/apl01-pdf-page'
import { Apl02PdfSection } from './pdf/apl02-pdf-page'
import { Ak07LampiranPdfSection, Ak07PdfSection } from './pdf/ak07-pdf-page'
import { Ak04PdfSection } from './pdf/ak04-pdf-page'
import { Ak01PdfSection } from './pdf/ak01-pdf-page'
import { Ak02PdfSection } from './pdf/ak02-pdf-page'
import { Ak03PdfSection } from './pdf/ak03-pdf-page'
import { ChecklistPdfPage } from './pdf/checklist-pdf-page'
import { PraSectionPdfSection } from './pdf/pra-section-pdf-page'
import { PAGE_PADDING, pdfStyles } from './pdf/pdf-primitives'

/** Bagian yang halaman-halamannya diberi footer MUK (APL-02 s/d MAPA). */
const FOOTER_SECTION_KEYS: PraSectionKey[] = ['mapa']

/**
 * Footer kiri tiap halaman blok APL-02 s/d MAPA: kode MUK (Materi Uji
 * Kompetensi) yang sedang aktif. `fixed` agar muncul di semua halaman blok.
 */
function MukFooter({ code }: { code?: string }) {
  if (!code) return null
  return (
    <Text
      fixed
      style={{ position: 'absolute', left: PAGE_PADDING.horizontal, bottom: 24, fontSize: 8 }}
    >
      MUK {code}
    </Text>
  )
}


/** Dokumen PDF export pra-asesmen (APL-01/02 opsional + seluruh bagian pra-asesmen). */
export function ExportPraAsesmenDocument({
  apl01,
  apl02,
  ak07,
  ak04,
  ak01,
  ak02,
  ak03,
  buktiData,
  sections,
  mukCode,
  checklistStatuses,
  checklistInstruments,
  checklistDate,
  checklistAsesorName,
}: {
  apl01?: Apl01FormData
  apl02?: Apl02FormData
  ak07?: Ak07FormData
  ak04?: Ak04FormData
  ak01?: Ak01FormData
  ak02?: Ak02FormData
  ak03?: Ak03FormData
  buktiData?: Apl01BuktiData
  sections: PraSectionData[]
  /** Kode MUK aktif untuk footer blok APL-02 s/d MAPA. */
  mukCode?: string
  checklistStatuses?: ChecklistStatuses
  checklistInstruments?: ChecklistInstrument[]
  checklistDate?: string
  checklistAsesorName?: string
}) {
  const schemaName = apl01?.schemaName ?? ''

  // Blok APL-02..MAPA memakai footer MUK; AK.02 & AK.03 dipisah ke blok
  // halaman tanpa footer.
  const sectionsWithFooter = sections.filter((section) => FOOTER_SECTION_KEYS.includes(section.key))
  const sectionsWithoutFooter = sections.filter((section) => !FOOTER_SECTION_KEYS.includes(section.key))

  return (
    <Document
      title={`DOKUMEN ASESI ${schemaName} - ${apl01?.asesi.fullName}`.toUpperCase()}
      author="Lembaga Sertifikasi Profesi"
      creator="LSP"
    >
      {/* Halaman 1 — Daftar Periksa Kelengkapan Dokumen Asesi. */}
      <Page size="A4" style={pdfStyles.page}>
        <ChecklistPdfPage
          schemaName={schemaName}
          statuses={checklistStatuses}
          instruments={checklistInstruments}
          dateText={checklistDate}
          asesorName={checklistAsesorName}
        />
      </Page>

      {/* Halaman 2 — Formulir Permohonan (FR.APL.01). */}
      {apl01 ? (
        <Page size="A4" style={pdfStyles.page}>
          <Apl01PdfSection data={apl01} />
        </Page>
      ) : null}

      {/* Halaman 3 — Daftar Unit Kompetensi + Bukti Kelengkapan Pemohon. */}
      {buktiData ? (
        <Page size="A4" style={pdfStyles.page}>
          <Apl01BuktiPdfSection data={buktiData} />
        </Page>
      ) : null}

      {/* Halaman APL-02 s/d MAPA — dengan footer MUK (mengalir). */}
      <Page size="A4" style={pdfStyles.page}>
        {apl02 ? (
          <View style={{ marginBottom: 18 }}>
            <Apl02PdfSection data={apl02} />
          </View>
        ) : null}
        {/* AK.07 Bagian A — mulai di halaman baru (setelah APL-02). */}
        {ak07 ? (
          <View break>
            <Ak07PdfSection data={ak07} />
          </View>
        ) : null}
        {/* AK.07 Lampiran 2 (Bagian B) — mulai di halaman baru. */}
        {ak07 ? (
          <View break>
            <Ak07LampiranPdfSection data={ak07} />
          </View>
        ) : null}
        {/* FR.AK.04 — mulai di halaman baru. */}
        {ak04 ? (
          <View break>
            <Ak04PdfSection data={ak04} />
          </View>
        ) : null}
        {/* FR.AK.01 — Persetujuan Asesmen dan Kerahasiaan — mulai di halaman baru. */}
        {ak01 ? (
          <View break>
            <Ak01PdfSection data={ak01} />
          </View>
        ) : null}
        {sectionsWithFooter.map((section) => (
          <View key={section.key} break>
            <PraSectionPdfSection data={section} />
          </View>
        ))}
        <MukFooter code={mukCode} />
      </Page>

      {/* Halaman AK.02 & AK.03 — tanpa footer MUK; tiap dokumen mulai di halaman baru. */}
      {ak02 || ak03 || sectionsWithoutFooter.length > 0 ? (
        <Page size="A4" style={pdfStyles.page}>
          {/* FR.AK.02 — Rekaman Asesmen Kompetensi (dokumen tersendiri). */}
          {ak02 ? <Ak02PdfSection data={ak02} /> : null}
          {/* FR.AK.03 — Umpan Balik Asesi (mulai di halaman baru bila AK.02 ada). */}
          {ak03 ? (
            <View break={Boolean(ak02)}>
              <Ak03PdfSection data={ak03} />
            </View>
          ) : null}
          {sectionsWithoutFooter.map((section, index) => (
            <View key={section.key} break={ak02 || ak03 ? true : index > 0}>
              <PraSectionPdfSection data={section} />
            </View>
          ))}
        </Page>
      ) : null}
    </Document>
  )
}
