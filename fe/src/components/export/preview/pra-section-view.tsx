// Pratinjau HTML read-only satu bagian pra-asesmen (dipakai di dalam dialog
// export). Mengikuti gaya pratinjau APL-01/APL-02.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { PraBlock, PraSectionData, PraSigner } from '../models/-pra-sections'

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{value || '—'}</dd>
    </div>
  )
}

function Block({ block }: { block: PraBlock }) {
  if (block.kind === 'heading') {
    return <h4 className="pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{block.text}</h4>
  }
  if (block.kind === 'note') {
    return (
      <p className="rounded border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
        {block.text}
      </p>
    )
  }
  if (block.kind === 'fields') {
    return (
      <dl className="grid gap-3 sm:grid-cols-2">
        {block.fields.map((field) => (
          <Field key={field.label} label={field.label} value={field.value} />
        ))}
      </dl>
    )
  }
  return (
    <div className="overflow-hidden rounded border border-slate-200">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            {block.table.columns.map((column) => (
              <th key={column} className="px-3 py-2 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.table.rows.length === 0 ? (
            <tr className="border-t border-slate-100">
              <td colSpan={block.table.columns.length} className="px-3 py-2 text-center text-slate-400">
                —
              </td>
            </tr>
          ) : (
            block.table.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-slate-100">
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-3 py-2 text-slate-700">
                    {cell || '—'}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

/** Blok tanda tangan satu penanda tangan (label, QR, garis + nama). */
function SignerBlock({ signer }: { signer: PraSigner }) {
  return (
    <div className="w-1/2 text-center">
      <p className="text-sm text-slate-700">{signer.role === 'asesi' ? 'Asesi,' : 'Asesor,'}</p>
      <div className="mt-3 mb-2 flex items-center justify-center">
        {signer.verifyToken ? <QRCodeSVG value={verifyUrl(signer.verifyToken)} size={64} /> : null}
      </div>
      <div className="border-t border-slate-400 pt-1 text-sm text-slate-900">{signer.name || ' '}</div>
    </div>
  )
}

/** Pratinjau satu bagian pra-asesmen sesuai data yang akan diekspor ke PDF. */
export function PraSectionView({ data }: { data: PraSectionData }) {
  return (
    <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-sm font-semibold text-slate-900">{data.code}</p>
        <p className="text-xs text-slate-500">{data.title}</p>
      </div>
      {data.blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
      {data.signers && data.signers.length > 0 ? (
        <div className={`flex gap-6 pt-2 ${data.signers.length > 1 ? 'justify-between' : 'justify-end'}`}>
          {data.signers.map((signer) => (
            <SignerBlock key={signer.role} signer={signer} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
