// Pratinjau HTML read-only FR.AK.02 (Rekaman Asesmen Kompetensi).
// Struktur identik dengan versi PDF (ak02-pdf-page.tsx) agar pratinjau = hasil
// ekspor. Header metode pada matriks diputar 90° seperti blanko.

import type { ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Ak02FormData, Ak02Signer } from '../models/-ak02'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

function HeaderTable({ data }: { data: Ak02FormData }) {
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

/** Satu baris lebar (label | nilai) pada matriks, menyesuaikan jumlah kolom. */
function FullWidthRow({
  label,
  hasMethods,
  methodCount,
  children,
}: {
  label: string
  hasMethods: boolean
  methodCount: number
  children: ReactNode
}) {
  if (!hasMethods) {
    return (
      <tr>
        <td className="border border-slate-900 px-2 py-1 align-top">
          <div className="font-bold">{label}</div>
          <div className="mt-1">{children}</div>
        </td>
      </tr>
    )
  }
  return (
    <tr>
      <td className="border border-slate-900 px-2 py-1 align-top font-bold">{label}</td>
      <td className="border border-slate-900 px-2 py-1 align-top" colSpan={methodCount}>
        {children}
      </td>
    </tr>
  )
}

function MatrixTable({ data }: { data: Ak02FormData }) {
  const hasMethods = data.methods.length > 0
  const unitWidth = hasMethods ? '40%' : '100%'
  const methodWidth = hasMethods ? `${60 / data.methods.length}%` : '0%'
  const totalCols = 1 + data.methods.length
  return (
    <table className="w-full border-collapse text-sm" style={{ tableLayout: 'fixed' }}>
      <thead>
        <tr>
          <th style={{ width: unitWidth }} className="border border-slate-900 px-2 py-1 text-left align-middle font-bold">
            Unit Kompetensi
          </th>
          {data.methods.map((method) => (
            <th key={method.id} style={{ width: methodWidth }} className="border border-slate-900 align-middle font-normal">
              <div className="flex h-[88px] items-center justify-center">
                <span className="block w-[88px] -rotate-90 text-center text-[10px] leading-tight">{method.name}</span>
              </div>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.units.length === 0 ? (
          <tr>
            <td className="border border-slate-900 px-2 py-1 text-slate-400" colSpan={totalCols}>
              —
            </td>
          </tr>
        ) : (
          data.units.map((unit) => (
            <tr key={unit.code}>
              <td className="border border-slate-900 px-2 py-1 align-top">
                <div className="text-xs text-slate-500">{unit.code}</div>
                <div>{unit.title}</div>
              </td>
              {data.methods.map((method) => (
                <td key={method.id} className="border border-slate-900 px-2 py-1 text-center align-middle">
                  <Box checked={unit.methods.includes(method.id)} />
                </td>
              ))}
            </tr>
          ))
        )}

        <FullWidthRow label="Rekomendasi hasil asesmen" hasMethods={hasMethods} methodCount={data.methods.length}>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span className="flex items-center gap-1">
              <Box checked={data.isRecommended === true} /> Kompeten
            </span>
            <span className="flex items-center gap-1">
              <Box checked={data.isRecommended === false} /> Belum kompeten
            </span>
          </div>
        </FullWidthRow>

        <FullWidthRow label="Tindak lanjut yang dibutuhkan" hasMethods={hasMethods} methodCount={data.methods.length}>
          {data.followUp.trim() ? (
            <span>{data.followUp}</span>
          ) : (
            <span className="text-slate-400">
              (Masukkan pekerjaan tambahan dan asesmen yang diperlukan untuk mencapai kompetensi)
            </span>
          )}
        </FullWidthRow>

        <FullWidthRow label="Komentar/ Observasi oleh asesor" hasMethods={hasMethods} methodCount={data.methods.length}>
          <span className="block min-h-[24px]">{data.comment}</span>
        </FullWidthRow>
      </tbody>
    </table>
  )
}

function SignatureTable({ signers }: { signers: Ak02Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const asesor = signers.find((signer) => signer.role === 'asesor')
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

        <tr>
          <td className="border border-slate-900 px-2 py-1 font-bold" colSpan={2}>
            Asesor :
          </td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Nama</td>
          <td className="border border-slate-900 px-2 py-1 align-top">: {asesor?.name ?? ''}</td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">No. Reg</td>
          <td className="border border-slate-900 px-2 py-1 align-top">: —</td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Tanda tangan dan Tanggal</td>
          <td className="border border-slate-900 px-2 py-1 align-top">
            <span>: </span>
            {asesor?.verifyToken ? (
              <div className="mt-1">
                <QRCodeSVG value={verifyUrl(asesor.verifyToken)} size={64} />
              </div>
            ) : null}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Pratinjau FR.AK.02. */
export function Ak02FormView({ data }: { data: Ak02FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">FR.AK.02: REKAMAN ASESMEN KOMPETENSI</p>
      <HeaderTable data={data} />
      <p className="text-sm text-slate-700">
        Beri tanda centang (√) di kolom yang sesuai untuk mencerminkan bukti yang sesuai untuk setiap Unit Kompetensi.
      </p>
      <MatrixTable data={data} />
      <SignatureTable signers={data.signers} />
    </div>
  )
}
