// Pratinjau HTML read-only FR.AK.03 (Umpan Balik Asesi).
// Struktur identik dengan versi PDF (ak03-pdf-page.tsx) agar pratinjau = hasil
// ekspor.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Ak03FormData, Ak03Signer } from '../models/-ak03'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

function HeaderTable({ data }: { data: Ak03FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">
            Skema Sertifikasi (KKNI/Okupasi/Klaster)
          </td>
          <td className="border border-slate-900 p-0" colSpan={2}>
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="w-[22%] border-b border-r border-slate-900 px-2 py-1">Judul</td>
                  <td className="border-b border-slate-900 px-2 py-1">: {data.schemaName}</td>
                </tr>
                <tr>
                  <td className="w-[22%] border-r border-slate-900 px-2 py-1">Nomor</td>
                  <td className="px-2 py-1">: {data.schemaCode}</td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">TUK</td>
          <td className="border border-slate-900 px-2 py-1" colSpan={2}>
            {data.tuk}
          </td>
        </tr>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">Nama Asesor</td>
          <td className="border border-slate-900 px-2 py-1" colSpan={2}>
            {data.asesorName}
          </td>
        </tr>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">Nama Asesi</td>
          <td className="border border-slate-900 px-2 py-1" colSpan={2}>
            {data.asesiName}
          </td>
        </tr>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">Tanggal Asesmen</td>
          <td className="border border-slate-900 p-0" colSpan={2}>
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="w-[22%] border-b border-r border-slate-900 px-2 py-1">Mulai</td>
                  <td className="border-b border-slate-900 px-2 py-1">: {data.startAt}</td>
                </tr>
                <tr>
                  <td className="w-[22%] border-r border-slate-900 px-2 py-1">Selesai</td>
                  <td className="px-2 py-1">: {data.endAt}</td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function FeedbackTable({ data }: { data: Ak03FormData }) {
  return (
    <table className="w-full border-collapse text-sm" style={{ tableLayout: 'fixed' }}>
      <thead>
        <tr>
          <th
            rowSpan={2}
            style={{ width: '40%' }}
            className="border border-slate-900 px-2 py-1 text-left align-middle font-bold"
          >
            KOMPONEN
          </th>
          <th
            colSpan={2}
            style={{ width: '20%' }}
            className="border border-slate-900 px-2 py-1 text-center align-middle font-bold"
          >
            Hasil
          </th>
          <th
            rowSpan={2}
            style={{ width: '40%' }}
            className="border border-slate-900 px-2 py-1 text-center align-middle font-bold"
          >
            Catatan/Komentar Asesi
          </th>
        </tr>
        <tr>
          <th style={{ width: '10%' }} className="border border-slate-900 px-2 py-1 text-center align-middle font-bold">
            Ya
          </th>
          <th style={{ width: '10%' }} className="border border-slate-900 px-2 py-1 text-center align-middle font-bold">
            Tidak
          </th>
        </tr>
      </thead>
      <tbody>
        {data.rows.length === 0 ? (
          <tr>
            <td className="border border-slate-900 px-2 py-1 text-slate-400" colSpan={4}>
              —
            </td>
          </tr>
        ) : (
          data.rows.map((row, index) => (
            <tr key={index}>
              <td className="border border-slate-900 px-2 py-1 align-top">{row.component}</td>
              <td className="border border-slate-900 px-2 py-1 text-center align-middle">
                <Box checked={row.result === true} />
              </td>
              <td className="border border-slate-900 px-2 py-1 text-center align-middle">
                <Box checked={row.result === false} />
              </td>
              <td className="border border-slate-900 px-2 py-1 align-top">{row.note}</td>
            </tr>
          ))
        )}
        <tr>
          <td className="border border-slate-900 px-2 py-1 align-top" colSpan={4}>
            <div className="font-bold">Catatan/komentar lainnya (apabila ada) :</div>
            <div className="mt-1 min-h-[24px]">{data.otherNotes}</div>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function SignatureTable({ signers }: { signers: Ak03Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="border border-slate-900 px-2 py-1 font-bold" colSpan={2}>
            Asesi :
          </td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Nama</td>
          <td className="border border-slate-900 px-2 py-1 align-top">: {asesi?.name ?? ''}</td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Tanda tangan dan Tanggal</td>
          <td className="border border-slate-900 px-2 py-1 align-top">
            <span>: </span>
            {asesi?.verifyToken ? (
              <div className="mt-1">
                <QRCodeSVG value={verifyUrl(asesi.verifyToken)} size={64} />
              </div>
            ) : null}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Pratinjau FR.AK.03. */
export function Ak03FormView({ data }: { data: Ak03FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">FR.AK.03: UMPAN BALIK ASESI</p>
      <HeaderTable data={data} />
      <p className="text-sm text-slate-700">
        Umpan balik dari Asesi (diisi oleh Asesi setelah pengambilan keputusan):
      </p>
      <FeedbackTable data={data} />
      <SignatureTable signers={data.signers} />
    </div>
  )
}
