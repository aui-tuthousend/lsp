// Pratinjau HTML read-only FR.AK.04 (Formulir Banding Asesmen). Struktur identik
// dengan versi PDF (ak04-pdf-page.tsx) agar pratinjau = hasil ekspor.

import type { Ak04FormData } from '../models/-ak04'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

function HeaderTable({ data }: { data: Ak04FormData }) {
  const rows = [
    { label: 'Skema Sertifikasi', value: data.schemaName },
    { label: 'Nomor Skema', value: data.schemaCode },
    { label: 'Nama Peserta', value: data.asesiName },
    { label: 'Nama Asesor', value: data.asesorName },
    { label: 'Tempat Uji Kompetensi', value: data.tuk },
    { label: 'Tanggal Asesmen', value: data.assessmentDate },
  ]
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td className="w-[32%] border border-slate-900 px-2 py-1 align-top">{row.label}</td>
            <td className="border border-slate-900 px-2 py-1">: {row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function QuestionTable({ data }: { data: Ak04FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[68%] border border-slate-900 px-2 py-1 text-left font-normal">
            Jawablah dengan <span className="font-bold">Ya</span> atau <span className="font-bold">Tidak</span>{' '}
            pertanyaan-pertanyaan berikut ini :
          </th>
          <th className="w-[16%] border border-slate-900 px-2 py-1 text-center font-bold">YA</th>
          <th className="w-[16%] border border-slate-900 px-2 py-1 text-center font-bold">TIDAK</th>
        </tr>
      </thead>
      <tbody>
        {data.questions.map((item, index) => (
          <tr key={index}>
            <td className="border border-slate-900 px-2 py-1 align-top">{item.question}</td>
            <td className="border border-slate-900 px-2 py-1 text-center align-top">
              <Box checked={item.answer === true} />
            </td>
            <td className="border border-slate-900 px-2 py-1 text-center align-top">
              <Box checked={item.answer === false} />
            </td>
          </tr>
        ))}

        <tr>
          <td className="border border-slate-900 px-2 py-1" colSpan={3}>
            Banding ini diajukan atas Keputusan Asesmen yang dibuat terhadap:
          </td>
        </tr>

        {/* Sub-tabel unit (Kode Unit | Judul Unit) — 40/60. */}
        <tr>
          <td className="border border-slate-900 p-0 align-top" colSpan={3}>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-[40%] border-b border-r border-slate-900 px-2 py-1 text-left font-bold">
                    Kode Unit
                  </th>
                  <th className="w-[60%] border-b border-slate-900 px-2 py-1 text-left font-bold">Judul Unit</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="h-6 border-b border-r border-slate-900 px-2 py-1" />
                  <td className="h-6 border-b border-slate-900 px-2 py-1" />
                </tr>
                <tr>
                  <td className="h-6 border-r border-slate-900 px-2 py-1" />
                  <td className="h-6 px-2 py-1" />
                </tr>
              </tbody>
            </table>
          </td>
        </tr>

        <tr>
          <td className="border border-slate-900 px-2 py-1" colSpan={3}>
            Banding ini diajukan atas alasan sebagai berikut :
          </td>
        </tr>
        <tr>
          <td className="min-h-[72px] border border-slate-900 px-2 py-1 align-top" colSpan={3}>
            {data.reason}
          </td>
        </tr>
        <tr>
          <td className="border border-slate-900 px-2 py-1" colSpan={3}>
            Anda mempunyai hak mengajukan banding jika Anda mendapatkan hasil yang Tidak Sah dan/atau Proses Tidak Sah
            atau Tidak Adil
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Pratinjau FR.AK.04. */
export function Ak04FormView({ data }: { data: Ak04FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">FR.AK-04: FORMULIR BANDING ASESMEN</p>
      <HeaderTable data={data} />
      <QuestionTable data={data} />
      <div className="flex flex-wrap gap-x-6 pt-4 text-sm">
        <span>Tanda tangan Asesi: ................................</span>
        <span>Tanggal : ................................</span>
      </div>
    </div>
  )
}
