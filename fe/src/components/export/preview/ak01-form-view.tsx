// Pratinjau HTML read-only FR.AK.01 (Persetujuan Asesmen dan Kerahasiaan).
// Struktur identik dengan versi PDF (ak01-pdf-page.tsx) agar pratinjau = hasil
// ekspor.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Ak01FormData, Ak01Signer } from '../models/-ak01'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

function HeaderTable({ data }: { data: Ak01FormData }) {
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
                  <td className="border-b border-slate-900 px-2 py-1">{data.schemaName}</td>
                </tr>
                <tr>
                  <td className="w-[22%] border-r border-slate-900 px-2 py-1">Nomor</td>
                  <td className="px-2 py-1">{data.schemaCode}</td>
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
      </tbody>
    </table>
  )
}

function EvidenceTable({ data }: { data: Ak01FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">Bukti yang akan dikumpulkan :</td>
          <td className="border border-slate-900 px-2 py-1 align-top">
            {data.evidence.length === 0 ? (
              <span className="text-slate-400">—</span>
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                {data.evidence.map((label, index) => (
                  <div key={index} className="flex items-start gap-1">
                    <Box checked />
                    <span>{label}</span>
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

function ImplementationTable({ data }: { data: Ak01FormData }) {
  const rows = [
    { label: 'Hari/ Tanggal', value: data.implementationDate },
    { label: 'Waktu', value: data.implementationTime },
    { label: 'TUK', value: data.tuk },
  ]
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">Pelaksanaan asesmen disepakati pada:</td>
          <td className="border border-slate-900 p-0">
            <table className="w-full border-collapse">
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.label}>
                    <td className={`px-2 py-1 ${index < rows.length - 1 ? 'border-b border-slate-900' : ''}`}>
                      {row.label} : {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function DeclarationsTable({ data }: { data: Ak01FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {data.statements.map((item, index) => (
          <tr key={index}>
            <td className="w-[30%] border border-slate-900 px-2 py-1 align-top font-bold">{item.role}</td>
            <td className="border border-slate-900 px-2 py-1 align-top">{item.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SignatureTable({ signers }: { signers: Ak01Signer[] }) {
  const asesi = signers.find((signer) => signer.role === 'asesi')
  const asesor = signers.find((signer) => signer.role === 'asesor')
  const rows = [
    { title: 'Nama Asesi:', name: asesi?.name, verifyToken: asesi?.verifyToken, signLabel: 'Tanda Tangan Asesi:' },
    { title: 'Nama Asesor:', name: asesor?.name, verifyToken: asesor?.verifyToken, signLabel: 'Tanda Tangan Asesor:' },
  ]
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.title}>
            <td className="w-[30%] border border-slate-900 px-2 py-1 align-top">
              {row.title} {row.name ?? ''}
            </td>
            <td className="w-[22%] border border-slate-900 px-2 py-1 align-top">Tanggal:</td>
            <td className="w-[48%] border border-slate-900 px-2 py-1 align-top">
              <p>{row.signLabel}</p>
              {row.verifyToken ? (
                <div className="mt-1">
                  <QRCodeSVG value={verifyUrl(row.verifyToken)} size={64} />
                </div>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Pratinjau FR.AK.01. */
export function Ak01FormView({ data }: { data: Ak01FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">FR.AK-01: PERSETUJUAN ASESMEN DAN KERAHASIAAN</p>
      <p className="text-sm text-slate-700">{data.intro}</p>
      <HeaderTable data={data} />
      <EvidenceTable data={data} />
      <ImplementationTable data={data} />
      <DeclarationsTable data={data} />
      <SignatureTable signers={data.signers} />
    </div>
  )
}
