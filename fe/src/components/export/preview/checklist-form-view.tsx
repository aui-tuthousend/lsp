// Pratinjau HTML read-only "Daftar Periksa Kelengkapan Dokumen Asesi" — dipakai
// di dalam dialog export. Struktur identik dengan Halaman 1 PDF
// (checklist-pdf-page.tsx) agar pratinjau = hasil ekspor.

import {
  buildChecklistRows,
  type ChecklistInstrument,
  type ChecklistStatuses,
} from '../models/-checklist'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

/** Pratinjau daftar periksa kelengkapan dokumen asesi. */
export function ChecklistFormView({
  schemaName,
  statuses,
  instruments,
  dateText = '',
  asesorName = '',
}: {
  schemaName: string
  statuses?: ChecklistStatuses
  /** Daftar instrumen (FR.MAPA.02); kosong/undefined → baris "Belum ditentukan". */
  instruments?: ChecklistInstrument[]
  /** Tanggal (mis. tanggal permohonan dibuat) yang ditampilkan di baris tanggal. */
  dateText?: string
  /** Nama asesor untuk baris tanda tangan. */
  asesorName?: string
}) {
  const rows = buildChecklistRows(instruments)
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div className="text-center">
        <p className="text-sm font-bold text-slate-900">DAFTAR PERIKSA KELENGKAPAN DOKUMEN ASESI</p>
        <p className="text-sm font-bold text-slate-900">SKEMA {schemaName.toUpperCase()}</p>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="w-[6%] border border-slate-900 px-2 py-1 text-center font-bold">NO</th>
            <th className="w-[55%] border border-slate-900 px-2 py-1 text-center font-bold">JENIS DOKUMEN</th>
            <th className="border border-slate-900 px-2 py-1 text-center font-bold" colSpan={2}>
              STATUS*
            </th>
            <th className="w-[21%] border border-slate-900 px-2 py-1 text-center font-bold">KETERANGAN</th>
          </tr>
          <tr>
            <th className="border border-slate-900 px-2 py-1" />
            <th className="border border-slate-900 px-2 py-1" />
            <th className="w-[9%] border border-slate-900 px-2 py-1 text-center font-bold">ADA</th>
            <th className="w-[9%] border border-slate-900 px-2 py-1 text-center font-bold">TIDAK</th>
            <th className="border border-slate-900 px-2 py-1" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            if (row.kind === 'section') {
              return (
                <tr key={index}>
                  <td className="border border-slate-900 px-2 py-1" colSpan={5}>
                    {row.text}
                  </td>
                </tr>
              )
            }
            if (row.kind === 'sub') {
              return (
                <tr key={index}>
                  <td className="border border-slate-900 px-2 py-1" />
                  <td className="border border-slate-900 px-2 py-1" colSpan={4}>
                    {row.text}
                  </td>
                </tr>
              )
            }
            return (
              <tr key={index}>
                <td className="border border-slate-900 px-2 py-1 text-center">{row.no}</td>
                <td
                  className={`whitespace-pre-line border border-slate-900 px-2 py-1 ${
                    row.muted ? 'italic text-slate-400' : ''
                  }`}
                >
                  {row.text}
                </td>
                <td className="border border-slate-900 px-2 py-1 text-center">
                  <Box checked={statuses?.[row.id] === 'ada'} />
                </td>
                <td className="border border-slate-900 px-2 py-1 text-center">
                  <Box checked={statuses?.[row.id] === 'tidak'} />
                </td>
                <td className="border border-slate-900 px-2 py-1" />
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="flex justify-end gap-3 pt-6 pr-5">
        <div className="flex flex-col w-[25%] items-center">
          {dateText ? <span className="pl-1"> {dateText}</span> : null}
        <p className="mt-1">ASESOR</p>
        <p className="mt-[5rem]">(................................)</p>
        <p>{asesorName.trim() ? `${asesorName}` : '(................................)'}</p>
        </div>
      </div>
    </div>
  )
}
