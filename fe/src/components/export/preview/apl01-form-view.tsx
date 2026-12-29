// Pratinjau HTML read-only form APL-01 (Formulir Permohonan) — ditampilkan di
// dalam dialog export. Struktur & urutan field dibuat identik dengan Halaman 2
// PDF (apl01-pdf-page.tsx) agar pratinjau = hasil ekspor.

import type { ReactNode } from 'react'
import type { Apl01FormData } from '../models/-apl01'

/** Satu baris tabel label | nilai. */
function Row({ label, children, last }: { label?: string; children: ReactNode; last?: boolean }) {
  return (
    <div className={`flex ${last ? '' : 'border-b border-slate-900'}`}>
      {label !== undefined ? (
        <div className="w-[30%] border-r border-slate-900 px-2 py-1.5 text-sm">{label}</div>
      ) : null}
      <div className="flex-1 px-2 py-1.5 text-sm">{children}</div>
    </div>
  )
}

function Table({ children }: { children: ReactNode }) {
  return <div className="border border-slate-900">{children}</div>
}

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="mr-1 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

/** Pratinjau form APL-01 sesuai data yang akan diekspor ke PDF. */
export function Apl01FormView({ data }: { data: Apl01FormData }) {
  const pribadi = data.asesi
  const edu = data.formalEducation
  const occ = data.occupationDetail

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div className="text-center">
        <p className="text-sm font-bold text-slate-900">FORMULIR PERMOHONAN SERTIFIKASI KOMPETENSI KERJA</p>
        <p className="text-sm font-bold text-slate-900">BIDANG SATUAN PENGAMANAN - {data.schemaName.toUpperCase()}</p>
      </div>

      <div>
        <p className="text-sm font-bold text-slate-900">Bagian 1 : Rincian Data Peserta</p>
        <p className="text-xs text-slate-600">
          Pada bagian ini, cantumkan data pribadi, pendidikan formal, dan data pekerjaan Anda pada saat ini.
        </p>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800">a. Data Pribadi</p>
        <Table>
          <Row label="Nomor KTP/SIM">{pribadi.nik}</Row>
          <Row label="Nama Lengkap">{pribadi.fullName}</Row>
          <Row label="Tempat, Tanggal lahir">{pribadi.birth}</Row>
          <Row label="Jenis Kelamin">Laki-laki / Wanita *</Row>
          <Row label="Kebangsaan">{pribadi.nationality}</Row>
          <Row label="Alamat Rumah">
            <div className="flex">
              <span className="flex-1">{pribadi.address}</span>
              <span>Kode pos: {data.postalCode}</span>
            </div>
          </Row>
          <Row label="Nomor Telepon/HP">
            <div className="flex">
              <span className="flex-1">Rumah: —</span>
              <span>HP: {pribadi.phone}</span>
            </div>
          </Row>
          <Row label="Alamat Email" last>
            {data.email}
          </Row>
        </Table>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800">
          b. Data Pendidikan Formal (diisi dengan pendidikan formal terakhir)
        </p>
        <Table>
          <Row label="Nama Institusi">{edu.institution}</Row>
          <Row label="Jurusan/program">{edu.major}</Row>
          <Row label="Strata">{edu.strata}</Row>
          <Row label="Tahun lulus:" last>
            {edu.year}
          </Row>
        </Table>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800">
          c. Data Pekerjaan (diisi dengan tempat bekerja saat ini)
        </p>
        <Table>
          <Row label="Nama Perusahaan">{occ.company}</Row>
          <Row label="Jabatan">{occ.position}</Row>
          <Row label="Alamat">{occ.address}</Row>
          <Row label="No Telp/fax" last>
            {occ.phone}
          </Row>
        </Table>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800">
          Nama yang akan diikutsertakan pada sertifikasi (diisi dengan huruf kapital/besar):
        </p>
        <div className="flex">
          {Array.from({ length: 20 }).map((_, index) => (
            <div key={index} className={`h-4 w-[5%] border-y border-l border-slate-900 ${index === 19 ? 'border-r' : ''}`} />
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-bold text-slate-900">Bagian 2 : Data Sertifikasi</p>
        <p className="text-xs text-slate-600">
          Tuliskan Judul dan Nomor Skema Sertifikasi serta Daftar Unit Kompetensi sesuai kode skema sertifikasi yang
          anda ajukan untuk mendapatkan pengakuan sesuai dengan latar belakang pendidikan, pelatihan serta pengalaman
          kerja yang anda miliki.
        </p>
      </div>

      <Table>
        <Row label="Skema Sertifikasi">{data.schemaName}</Row>
        <Row label="Nomor">{data.schemaCode}</Row>
        <Row label="Tujuan Asesmen" last>
          <div className="space-y-1">
            <div className="flex">
              <span className="w-1/2">
                <Box checked={data.purposeKey === 'SERTIFIKASI'} />
                Sertifikasi
              </span>
              <span>
                <Box checked={data.purposeKey === 'REKOGNISI_PEMBELAJARAN_LAMPAU'} />
                Rekognisi Pembelajaran Lampau
              </span>
            </div>
            <div className="flex">
              <span className="w-1/2">
                <Box checked={data.purposeKey === 'SERTIFIKASI_ULANG'} />
                Sertifikasi Ulang
              </span>
              <span>
                <Box checked={data.purposeKey === 'PENGAKUAN_KOMPETENSI_TERKINI'} />
                Pengakuan Kompetensi Terkini (PKT)
              </span>
            </div>
          </div>
        </Row>
      </Table>
    </div>
  )
}
