// Blok PDF satu bagian pra-asesmen — dipakai di dalam dokumen export gabungan.
// Hanya di-load dinamis di sisi klien.

import { Text, View } from '@react-pdf/renderer'
import type { PraBlock, PraSectionData, PraTable } from './-pra-sections'
import { PdfField, PdfHeader, PdfSignature, pdfStyles } from './pdf-primitives'

function columnWidths(table: PraTable): string[] {
  if (table.widths && table.widths.length === table.columns.length) return table.widths
  const equal = `${Math.floor(100 / table.columns.length)}%`
  return table.columns.map(() => equal)
}

function Table({ table }: { table: PraTable }) {
  const widths = columnWidths(table)
  return (
    <View>
      <View style={pdfStyles.tableHeader}>
        {table.columns.map((column, index) => (
          <Text key={column} style={[pdfStyles.th, { width: widths[index] }]}>
            {column}
          </Text>
        ))}
      </View>
      {table.rows.length === 0 ? (
        <Text style={pdfStyles.muted}>—</Text>
      ) : (
        table.rows.map((row, rowIndex) => (
          <View key={rowIndex} style={pdfStyles.tableRow}>
            {row.map((cell, cellIndex) => (
              <Text key={cellIndex} style={{ width: widths[cellIndex] }}>
                {cell || '—'}
              </Text>
            ))}
          </View>
        ))
      )}
    </View>
  )
}

function Block({ block }: { block: PraBlock }) {
  if (block.kind === 'heading') {
    return <Text style={[pdfStyles.fieldLabel, { marginTop: 6, marginBottom: 3 }]}>{block.text}</Text>
  }
  if (block.kind === 'note') {
    return <Text style={pdfStyles.muted}>{block.text}</Text>
  }
  if (block.kind === 'fields') {
    return (
      <View style={pdfStyles.grid}>
        {block.fields.map((field) => (
          <PdfField key={field.label} label={field.label} value={field.value} />
        ))}
      </View>
    )
  }
  return <Table table={block.table} />
}

/** Blok satu bagian (mis. FR.AK.07) pada dokumen export (mengalir). */
export function PraSectionPdfSection({ data }: { data: PraSectionData }) {
  return (
    <View>
      <PdfHeader title={data.code} subtitle={data.title} />
      {data.blocks.map((block, index) => (
        <View key={index} style={{ marginBottom: 8 }}>
          <Block block={block} />
        </View>
      ))}
      {data.signers && data.signers.length > 0 ? (
        <View
          style={[pdfStyles.footer, data.signers.length > 1 ? { justifyContent: 'space-between' } : undefined]}
        >
          {data.signers.map((signer) => (
            <PdfSignature
              key={signer.role}
              role={signer.role === 'asesi' ? 'Asesi,' : 'Asesor,'}
              name={signer.name}
              signatureUrl={signer.signatureUrl}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}
