// Pratinjau HTML read-only FR.APL.02 (Asesmen Mandiri). Struktur identik dengan
// versi PDF (apl02-pdf-page.tsx) agar pratinjau = hasil ekspor.

import { QRCodeSVG } from 'qrcode.react'
import { verifyUrl } from '../models/-qr'
import type { Apl02FormData, Apl02UnitGroup } from '../models/-apl02'

function Box({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-slate-900 align-[-3px]">
      {checked ? (
        <span className="mb-[3px] block h-[8px] w-[4px] rotate-45 border-b-2 border-r-2 border-slate-900" />
      ) : null}
    </span>
  )
}

/** Tabel header skema: sel pertama membentang dua baris (Judul & Nomor). */
function HeaderTable({ data }: { data: Apl02FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[40%] border border-slate-900 px-2 py-1 align-top">
            Skema Sertifikasi (KKNI/Okupasi/Klaster)
          </td>
          <td className="border border-slate-900 p-0">
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="w-[20%] border-b border-r border-slate-900 px-2 py-1">Judul</td>
                  <td className="border-b border-slate-900 px-2 py-1">: {data.schemaName}</td>
                </tr>
                <tr>
                  <td className="w-[20%] border-r border-slate-900 px-2 py-1">Nomor</td>
                  <td className="px-2 py-1">: {data.schemaCode}</td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Panduan asesmen mandiri (judul + daftar instruksi). */
function Instructions() {
  return (
    <div className="space-y-1">
      <p className="text-sm font-bold text-slate-900">PANDUAN ASESMEN MANDIRI</p>
      <ol className="list-decimal space-y-0.5 pl-5 text-sm text-slate-700">
        <li>Baca setiap pertanyaan di kolom sebelah kiri</li>
        <li>Beri tanda centang (√) pada kotak jika Anda yakin dapat melakukan tugas yang dijelaskan</li>
        <li>
          Isi kolom di sebelah kanan dengan mendaftar bukti yang Anda miliki untuk membuktikan bahwa Anda melakukan
          tugas-tugas ini.
        </li>
      </ol>
    </div>
  )
}

/** Tabel "Rincian Bukti Pendukung" — satu baris kosong (template). */
function BuktiTable() {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th className="w-[8%] border border-slate-900 px-2 py-1 text-left font-bold">No</th>
          <th className="w-[52%] border border-slate-900 px-2 py-1 text-left font-bold">Rincian Bukti Pendukung</th>
          <th className="w-[20%] border border-slate-900 px-2 py-1 text-left font-bold">Memenuhi Syarat</th>
          <th className="w-[20%] border border-slate-900 px-2 py-1 text-left font-bold">Tidak Memenuhi Syarat</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="border border-slate-900 px-2 py-1 align-top">1</td>
          <td className="border border-slate-900 px-2 py-1 align-top" />
          <td className="border border-slate-900 px-2 py-1 align-top">
            <Box />
          </td>
          <td className="border border-slate-900 px-2 py-1 align-top">
            <Box />
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Tabel info unit (Kode & Judul Unit Kompetensi). */
function UnitInfoTable({ group }: { group: Apl02UnitGroup }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Kode Unit Kompetensi</td>
          <td className="border border-slate-900 px-2 py-1 align-top">{group.code}</td>
        </tr>
        <tr>
          <td className="w-[35%] border border-slate-900 px-2 py-1 align-top">Judul Unit Kompetensi</td>
          <td className="border border-slate-900 px-2 py-1 align-top">{group.title}</td>
        </tr>
      </tbody>
    </table>
  )
}

/** Tabel pertanyaan asesmen mandiri per unit (header dua baris: Penilaian | K | BK). */
function QuestionTable({ group }: { group: Apl02UnitGroup }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          <th rowSpan={2} className="w-[6%] border border-slate-900 px-2 py-1 align-middle text-left font-bold">
            No
          </th>
          <th rowSpan={2} className="w-[54%] border border-slate-900 px-2 py-1 align-middle text-left font-bold">
            Daftar Pertanyaan (Asesmen Mandiri/Self Assessment) Apakah anda dapat
          </th>
          <th colSpan={2} className="border border-slate-900 px-2 py-1 text-left font-bold">
            Penilaian
          </th>
          <th rowSpan={2} className="w-[24%] border border-slate-900 px-2 py-1 align-middle text-left font-bold">
            Bukti-bukti Pendukung*
          </th>
        </tr>
        <tr>
          <th className="w-[8%] border border-slate-900 px-2 py-1 text-left font-bold">K</th>
          <th className="w-[8%] border border-slate-900 px-2 py-1 text-left font-bold">BK</th>
        </tr>
      </thead>
      <tbody>
        {group.elements.length === 0 ? (
          <tr>
            <td colSpan={5} className="border border-slate-900 px-2 py-1 align-top text-slate-400">
              —
            </td>
          </tr>
        ) : (
          group.elements.map((element, index) => (
            <tr key={index}>
              <td className="border border-slate-900 px-2 py-1 align-top">{index + 1}</td>
              <td className="border border-slate-900 px-2 py-1 align-top">{element.title}</td>
              <td className="border border-slate-900 px-2 py-1 align-top">
                <Box checked={element.isCompetent === true} />
              </td>
              <td className="border border-slate-900 px-2 py-1 align-top">
                <Box checked={element.isCompetent === false} />
              </td>
              <td className="border border-slate-900 px-2 py-1 align-top" />
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

/** Bagian keputusan (rekomendasi asesor) + kolom tanda tangan asesi/asesor. */
function DecisionTable({ data }: { data: Apl02FormData }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className="w-[50%] border border-slate-900 px-2 py-1 align-top">
            <p className="font-bold">Rekomendasi Untuk Asesi:</p>
            <div className="mt-1 space-y-1">
              <div className="flex items-center gap-1">
                <Box checked={data.isRecommended === true} />
                <span>Asesmen dapat dapat dilanjutkan</span>
              </div>
              <div className="flex items-center gap-1">
                <Box checked={data.isRecommended === false} />
                <span>Asesmen tidak dapat dapat dilanjutkan</span>
              </div>
            </div>
          </td>
          <td className="w-[50%] border border-slate-900 p-0 align-top">
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td className="border-b border-slate-900 px-2 py-1 font-bold">Asesi :</td>
                </tr>
                <tr>
                  <td className="border-b border-slate-900 p-0">
                    <table className="w-full border-collapse">
                      <tbody>
                        <tr>
                          <td className="w-[45%] border-r border-slate-900 px-2 py-1 align-top">Nama</td>
                          <td className="px-2 py-1 align-top">{data.asesiName}</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td className="border-b border-slate-900 p-0">
                    <table className="w-full border-collapse">
                      <tbody>
                        <tr>
                          <td className="w-[45%] border-r border-slate-900 px-2 py-1 align-top">
                            Tanda tangan / Tanggal
                          </td>
                          <td className="px-2 py-1 align-top">
                            {data.asesiVerifyToken ? (
                              <QRCodeSVG value={verifyUrl(data.asesiVerifyToken)} size={64} />
                            ) : null}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td className="border-b border-slate-900 px-2 py-1 font-bold">Ditinjau Oleh Asesor :</td>
                </tr>
                <tr>
                  <td className="border-b border-slate-900 p-0">
                    <table className="w-full border-collapse">
                      <tbody>
                        <tr>
                          <td className="w-[45%] border-r border-slate-900 px-2 py-1 align-top">Nama :</td>
                          <td className="px-2 py-1 align-top">{data.asesorName}</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td className="border-b border-slate-900 p-0">
                    <table className="w-full border-collapse">
                      <tbody>
                        <tr>
                          <td className="w-[45%] border-r border-slate-900 px-2 py-1 align-top">No. Reg.</td>
                          <td className="px-2 py-1 align-top">—</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td className="p-0">
                    <table className="w-full border-collapse">
                      <tbody>
                        <tr>
                          <td className="w-[45%] border-r border-slate-900 px-2 py-1 align-top">
                            Tanda tangan / Tanggal
                          </td>
                          <td className="px-2 py-1 align-top">
                            {data.asesorVerifyToken ? (
                              <QRCodeSVG value={verifyUrl(data.asesorVerifyToken)} size={64} />
                            ) : null}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Pratinjau form APL-02 sesuai data yang akan diekspor ke PDF. */
export function Apl02FormView({ data }: { data: Apl02FormData }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <p className="text-center text-sm font-bold text-slate-900">FR-APL-02: ASESMEN MANDIRI</p>
      <HeaderTable data={data} />
      <Instructions />
      <BuktiTable />

      {data.groups.map((group, groupIndex) => (
        <div key={groupIndex} className="space-y-2">
          <UnitInfoTable group={group} />
          <QuestionTable group={group} />
        </div>
      ))}

      <DecisionTable data={data} />

      <p className="text-xs text-slate-500">*) Harap ditulis sesuai bukti pendukung yang dilampirkan</p>
    </div>
  )
}
