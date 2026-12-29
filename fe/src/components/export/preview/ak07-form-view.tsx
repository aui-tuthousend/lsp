// Pratinjau HTML read-only FR.AK.07 (Ceklis Penyesuaian yang Wajar dan
// Beralasan). Struktur identik dengan versi PDF (ak07-pdf-page.tsx): halaman
// AK.07 (Bagian A) + Lampiran 2 (Bagian B) agar pratinjau = hasil ekspor.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Ak07BagianARow, Ak07BagianBRow, Ak07FormData, Ak07Signer } from '../models/-ak07'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

function HeaderTable({ data }: { data: Ak07FormData }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: 'Nama Sertifikasi (Skema/Okupasi/Klaster)',
      value: (
        <span className="flex justify-between gap-4">
          <span>{data.schemaName}</span>
          <span>Nomor : {data.schemaCode}</span>
        </span>
      ),
    },
    { label: 'TUK', value: data.tuk },
    { label: 'Nama Asesor', value: data.asesorName },
    { label: 'Nama Asesi', value: data.asesiName },
    { label: 'Tanggal', value: data.date },
  ]
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">{row.label}</td>
            <td className="border border-slate-900 px-2 py-1">{row.value}</td>
          </tr>
        ))}
        <tr>
          <td className="border border-slate-900 px-2 py-1 text-xs" colSpan={2}>
            *CoretYangTidakPerlu
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function PotensiTable({ data }: { data: Ak07FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[22%] border border-slate-900 px-2 py-1 align-top">Potensi Asesi</td>
          <td className="border border-slate-900 px-2 py-1">
            {data.potensi.length === 0 ? (
              <span className="text-slate-400">—</span>
            ) : (
              <div className="space-y-1">
                {data.potensi.map((item) => (
                  <div key={item.label} className="flex items-center gap-1">
                    <Box checked={item.checked} />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            )}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function BagianATable({ rows }: { rows: Ak07BagianARow[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[6%] border border-slate-900 px-2 py-1 text-center font-bold">No</th>
          <th className="w-[42%] border border-slate-900 px-2 py-1 text-center font-bold">
            Mengidentifikasi Kebutuhan dan Karakteristik Asesi
          </th>
          <th className="w-[18%] border border-slate-900 px-2 py-1 text-center font-bold" colSpan={2}>
            Diperlukan Penyesuaian?
          </th>
          <th className="w-[34%] border border-slate-900 px-2 py-1 text-center font-bold">Keterangan</th>
        </tr>
        <tr>
          <th className="border border-slate-900 px-2 py-1" />
          <th className="border border-slate-900 px-2 py-1" />
          <th className="w-[9%] border border-slate-900 px-2 py-1 text-center font-bold">Ya</th>
          <th className="w-[9%] border border-slate-900 px-2 py-1 text-center font-bold">Tidak</th>
          <th className="border border-slate-900 px-2 py-1" />
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td className="border border-slate-900 px-2 py-1 text-slate-400" colSpan={5}>
              —
            </td>
          </tr>
        ) : (
          rows.flatMap((row) => {
            // Tiap opsi = satu baris/sel tersendiri; kolom kiri menyatu (rowSpan).
            const options: ({ label: string; checked: boolean } | null)[] =
              row.keterangan.length > 0 ? row.keterangan : [null]
            return options.map((item, optionIndex) => (
              <tr key={`${row.no}-${optionIndex}`}>
                {optionIndex === 0 ? (
                  <>
                    <td
                      rowSpan={options.length}
                      className="border border-slate-900 px-2 py-1 text-center align-top"
                    >
                      {row.no}
                    </td>
                    <td rowSpan={options.length} className="border border-slate-900 px-2 py-1 align-top">
                      {row.characteristic}
                    </td>
                    <td
                      rowSpan={options.length}
                      className="border border-slate-900 px-2 py-1 text-center align-top"
                    >
                      <Box checked={row.isRequired === true} />
                    </td>
                    <td
                      rowSpan={options.length}
                      className="border border-slate-900 px-2 py-1 text-center align-top"
                    >
                      <Box checked={row.isRequired === false} />
                    </td>
                  </>
                ) : null}
                <td className="border border-slate-900 px-2 py-1 align-top">
                  {item ? (
                    <div className="flex items-start gap-1">
                      <Box checked={item.checked} />
                      <span>{item.label}</span>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))
          })
        )}
      </tbody>
    </table>
  )
}

function BagianBTable({ rows }: { rows: Ak07BagianBRow[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[42%] border border-slate-900 px-2 py-1 text-center font-bold">Rekam Rencana Asesmen</th>
          <th className="w-[8%] border border-slate-900 px-2 py-1 text-center font-bold">Ya**</th>
          <th className="w-[8%] border border-slate-900 px-2 py-1 text-center font-bold">Tidak**</th>
          <th className="w-[42%] border border-slate-900 px-2 py-1 text-center font-bold">
            Keputusan Penyesuaian***
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.no}>
            <td className="border border-slate-900 px-2 py-1 align-top">
              {row.no}. {row.question}
            </td>
            <td className="border border-slate-900 px-2 py-1 text-center align-top">
              <Box checked={row.answer === true} />
            </td>
            <td className="border border-slate-900 px-2 py-1 text-center align-top">
              <Box checked={row.answer === false} />
            </td>
            <td className="border border-slate-900 px-2 py-1 align-top">
              <div className="space-y-0.5">
                {row.keputusan.map((item) => (
                  <p key={item.label}>
                    {item.label}: {item.value}
                  </p>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function HasilList({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="mt-2 space-y-1">
      <p className="font-bold">Hasil penyesuaian yang wajar dan beralasan disepakati menggunakan:</p>
      <ol className="space-y-0.5">
        {items.map((item, index) => (
          <li key={item.label}>
            {index + 1}) {item.label}: {item.value}
          </li>
        ))}
      </ol>
    </div>
  )
}

function SignatureTable({ signers }: { signers: Ak07Signer[] }) {
  const asesor = signers.find((signer) => signer.role === 'asesor')
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const rows = [
    { title: 'Nama Asesor', signer: asesor, role: 'Asesor' },
    { title: 'Nama Asesi', signer: asesi, role: 'Asesi' },
  ]
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.title}>
            <td className="w-1/2 border border-slate-900 px-2 py-1 align-top">
              {row.title} : {row.signer?.name ?? ''}
            </td>
            <td className="w-1/2 border border-slate-900 px-2 py-1 align-top">
              <p>Tanggal dan Tanda Tangan {row.role} :</p>
              {row.signer?.verifyToken ? (
                <div className="mt-1 flex justify-center">
                  <QRCodeSVG value={verifyUrl(row.signer.verifyToken)} size={64} />
                </div>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Pratinjau FR.AK.07 (halaman AK.07 + Lampiran 2). */
export function Ak07FormView({ data }: { data: Ak07FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">
        FR.AK.07. CEKLIS PENYESUAIAN YANG WAJAR DAN BERALASAN
      </p>
      <HeaderTable data={data} />

      <div className="space-y-1">
        <p className="font-bold">PANDUAN BAGI ASESOR</p>
        <ul className="list-disc space-y-0.5 pl-5">
          {data.panduan.map((text, index) => (
            <li key={index}>{text}</li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <p className="font-bold">Potensi Asesi</p>
        <PotensiTable data={data} />
      </div>

      <div className="space-y-2">
        <p className="font-bold">Bagian A. Penyesuaian sesuai karakteristik asesi</p>
        <BagianATable rows={data.bagianA} />
      </div>

      {/* Lampiran 2 (Bagian B) — dipisah dari Bagian A (halaman baru). */}
      <div className="space-y-2 border-t border-dashed border-slate-300 pt-4">
        <p className="text-center text-sm font-bold text-slate-900">
          Bagian B. Penyesuaian rencana asesmen sesuai acuan pembanding, potensi asesi dan konteks asesi.
        </p>
        <BagianBTable rows={data.bagianB} />
        <HasilList items={data.hasil} />
        <SignatureTable signers={data.signers} />
      </div>
    </div>
  )
}
