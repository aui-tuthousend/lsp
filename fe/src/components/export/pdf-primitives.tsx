// Primitif bersama untuk dokumen PDF export (gaya form LSP).
//
// Modul ini HANYA di-load dinamis di sisi klien (lihat export-application-dialog)
// agar tidak ikut bundel SSR.

import { Image, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { ReactNode } from 'react'

export const pdfStyles = StyleSheet.create({
  page: {
    paddingVertical: 32,
    paddingHorizontal: 36,
    fontSize: 9,
    fontFamily: 'Helvetica',
    color: '#0f172a',
    lineHeight: 1.4,
  },
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: '#0f172a',
    paddingBottom: 8,
    marginBottom: 12,
    textAlign: 'center',
  },
  headerTitle: { fontSize: 12, fontFamily: 'Helvetica-Bold' },
  headerSubtitle: { fontSize: 9, marginTop: 2, color: '#475569' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  section: { marginBottom: 12 },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    backgroundColor: '#f1f5f9',
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginBottom: 6,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  field: { width: '50%', marginBottom: 6, paddingRight: 8 },
  fieldFull: { width: '100%', marginBottom: 6 },
  fieldLabel: { fontSize: 7.5, color: '#64748b' },
  fieldValue: { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 3,
    marginBottom: 3,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2e8f0',
    paddingVertical: 3,
  },
  th: { fontSize: 7.5, fontFamily: 'Helvetica-Bold', color: '#475569' },
  footer: { marginTop: 18, flexDirection: 'row', justifyContent: 'flex-end' },
  signBox: { width: '45%', textAlign: 'center' },
  signImage: { height: 40, marginTop: 8, marginBottom: 4, objectFit: 'contain' },
  signSpace: { height: 40, marginTop: 8, marginBottom: 4 },
  signLine: { marginTop: 40, borderTopWidth: 0.5, borderTopColor: '#0f172a', paddingTop: 3 },
  muted: { color: '#64748b' },
})

export function PdfHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={pdfStyles.header}>
      <Text style={pdfStyles.headerTitle}>{title}</Text>
      <Text style={pdfStyles.headerSubtitle}>{subtitle}</Text>
    </View>
  )
}

export function PdfField({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <View style={full ? pdfStyles.fieldFull : pdfStyles.field}>
      <Text style={pdfStyles.fieldLabel}>{label}</Text>
      <Text style={pdfStyles.fieldValue}>{value}</Text>
    </View>
  )
}

export function PdfSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={pdfStyles.section} wrap={false}>
      <Text style={pdfStyles.sectionTitle}>{title}</Text>
      {children}
    </View>
  )
}

/**
 * Blok tanda tangan pada area footer: label peran, gambar tanda tangan digital
 * (bila tersedia), lalu garis + nama penanda tangan.
 */
export function PdfSignature({ role, name, signatureUrl }: { role: string; name?: string; signatureUrl?: string }) {
  return (
    <View style={pdfStyles.signBox}>
      <Text>{role}</Text>
      {signatureUrl ? <Image src={signatureUrl} style={pdfStyles.signImage} /> : <View style={pdfStyles.signSpace} />}
      <View style={pdfStyles.signLine}>
        <Text>{name ?? ' '}</Text>
      </View>
    </View>
  )
}
