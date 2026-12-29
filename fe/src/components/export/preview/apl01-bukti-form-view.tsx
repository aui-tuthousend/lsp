// Pratinjau HTML read-only lampiran FR.APL.01 (Halaman 3): "Daftar Unit
// Kompetensi" + "Bagian 3 : Bukti Kelengkapan Pemohon". Struktur identik dengan
// versi PDF (apl01-bukti-pdf-page.tsx) agar pratinjau = hasil ekspor.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Apl01BuktiData, Apl01EvidenceRow, Apl01RekomendasiData, Apl01UnitRow } from '../models/-apl01-bukti'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

/** Tabel "Daftar Unit Kompetensi". */
function UnitsTable({ units }: { units: Apl01UnitRow[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[7%] border border-slate-900 px-2 py-1 text-center font-bold">No</th>
          <th className="w-[24%] border border-slate-900 px-2 py-1 text-center font-bold">Kode Unit</th>
          <th className="w-[54%] border border-slate-900 px-2 py-1 text-center font-bold">Judul Unit Kompetensi</th>
          <th className="w-[15%] border border-slate-900 px-2 py-1 text-center font-bold">Jenis Standar</th>
        </tr>
      </thead>
      <tbody>
        {units.length === 0 ? (
          <tr>
            <td className="border border-slate-900 px-2 py-1" colSpan={4}>
              —
            </td>
          </tr>
        ) : (
          units.map((unit) => (
            <tr key={unit.no}>
              <td className="border border-slate-900 px-2 py-1">{unit.no}</td>
              <td className="border border-slate-900 px-2 py-1">{unit.code}</td>
              <td className="border border-slate-900 px-2 py-1">{unit.title}</td>
              <td className="border border-slate-900 px-2 py-1">{unit.standard}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

/** Tabel bukti kelengkapan (3.1 / 3.2). */
function EvidenceTable({ rows }: { rows: Apl01EvidenceRow[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[6%] border border-slate-900 px-2 py-1 text-center font-bold">No</th>
          <th className="w-[43%] border border-slate-900 px-2 py-1 text-center font-bold">Bukti Persyaratan</th>
          <th className="w-[17%] border border-slate-900 px-2 py-1 text-center font-bold">Memenuhi Syarat</th>
          <th className="w-[18%] border border-slate-900 px-2 py-1 text-center font-bold">Tidak Memenuhi Syarat</th>
          <th className="w-[16%] border border-slate-900 px-2 py-1 text-center font-bold">Tidak ada</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td className="border border-slate-900 px-2 py-1" colSpan={5}>
              —
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.no}>
              <td className="border border-slate-900 px-2 py-1">{row.no}</td>
              <td className="border border-slate-900 px-2 py-1">{row.label}</td>
              <td className="border border-slate-900 px-2 py-1 text-center">
                <Box checked={row.status === 'memenuhi'} />
              </td>
              <td className="border border-slate-900 px-2 py-1 text-center">
                <Box checked={row.status === 'tidak_memenuhi'} />
              </td>
              <td className="border border-slate-900 px-2 py-1 text-center">
                <Box checked={row.status === 'tidak_ada'} />
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

/** Blok tanda tangan bertajuk (judul + baris field; baris ttd bisa berisi QR). */
function SignBlock({
  title,
  fields,
}: {
  title: string
  fields: { label: string; value?: string; qrToken?: string }[]
}) {
  return (
    <div>
      <div className="border-b border-slate-900 px-2 py-1 text-center font-bold">{title}</div>
      {fields.map((field, index) => (
        <div
          key={field.label}
          className={`min-h-[15px] px-2 py-1 ${index === fields.length - 1 ? '' : 'border-b border-slate-900'}`}
        >
          {field.label}:{field.value ? ` ${field.value}` : ''}
          {field.qrToken ? (
            <div className="mt-1 flex justify-center">
              <QRCodeSVG value={verifyUrl(field.qrToken)} size={64} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}

/** Blok "Rekomendasi" + "Catatan" beserta kolom tanda tangan. */
function RekomendasiBlock({ data }: { data: Apl01RekomendasiData }) {
  return (
    <div className="border border-slate-900">
      <div className="grid grid-cols-[55%_45%]">
        <div className="border-r border-slate-900 p-2">
          <p className="font-bold">Rekomendasi:</p>
          <p className="mt-1">Berdasarkan ketentuan persyaratan dasar pemohon, maka pemohon:</p>
          <p className="mt-2 flex items-center gap-1">
            <Box checked={data.decision === 'diterima'} />
            <span>Diterima sebagai peserta</span>
          </p>
          <p className="mt-1 flex items-center gap-1">
            <Box checked={data.decision === 'tidak_diterima'} />
            <span>Tidak diterima sebagai peserta</span>
          </p>
        </div>
        <div>
          <SignBlock
            title="Pemohon Sertifikasi"
            fields={[
              { label: 'Nama', value: data.pemohonName },
              { label: 'Tanggal', value: data.pemohonDate },
              { label: 'Tanda Tangan', qrToken: data.pemohonVerifyToken },
            ]}
          />
        </div>
      </div>
      <div className="grid grid-cols-[55%_45%] border-t border-slate-900">
        <div className="min-h-[90px] border-r border-slate-900 p-2">
          <p className="font-bold">Catatan:</p>
          {data.note ? <p className="mt-1 whitespace-pre-line">{data.note}</p> : null}
        </div>
        <div>
          <SignBlock
            title="LSP PP POLRI"
            fields={[{ label: 'Nama' }, { label: 'No. Register' }, { label: 'Tanggal' }, { label: 'Tanda Tangan' }]}
          />
        </div>
      </div>
    </div>
  )
}

/** Pratinjau lampiran APL-01: Daftar Unit Kompetensi + Bagian 3. */
export function Apl01BuktiFormView({ data }: { data: Apl01BuktiData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="font-bold text-slate-900">Daftar Unit Kompetensi:</p>
      <UnitsTable units={data.units} />

      <p className="font-bold text-slate-900">Bagian 3 : Bukti Kelengkapan Pemohon</p>

      <div className="space-y-2">
        <p className="font-bold text-slate-900">3.1 Bukti Persyaratan Dasar</p>
        <EvidenceTable rows={data.persyaratanDasar} />
      </div>

      <div className="space-y-2">
        <p className="font-bold text-slate-900">3.2 Bukti Administrasi</p>
        <EvidenceTable rows={data.administrasi} />
      </div>

      <RekomendasiBlock data={data.rekomendasi} />
    </div>
  )
}
