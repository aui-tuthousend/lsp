// Pratinjau HTML read-only form APL-01 (ditampilkan di dalam dialog export).

import { QRCodeSVG } from 'qrcode.react'
import type { ReactNode } from 'react'
import { verifyUrl } from './-qr'
import type { Apl01FormData } from './-apl01'

function Field({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <div className={full ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{value || '—'}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="rounded bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-800">{title}</h3>
      {children}
    </section>
  )
}

/** Pratinjau form APL-01 sesuai data yang akan diekspor ke PDF. */
export function Apl01FormView({ data }: { data: Apl01FormData }) {
  return (
    <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-sm font-semibold text-slate-900">
          FR.APL.01 — PERMOHONAN SERTIFIKASI KOMPETENSI
        </p>
        <p className="text-xs text-slate-500">LEMBAGA SERTIFIKASI PROFESI</p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <Field label="Nomor Permohonan" value={data.code} />
        <Field label="Status" value={data.status} />
        <Field label="Dibuat" value={data.createdAt} />
        <Field label="Diajukan" value={data.submittedAt} />
      </dl>

      <Section title="A. Data Pribadi Asesi">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama Lengkap" value={data.asesi.fullName} />
          <Field label="NIK" value={data.asesi.nik} />
          <Field label="Jenis Kelamin" value={data.asesi.gender} />
          <Field label="Tempat / Tanggal Lahir" value={data.asesi.birth} />
          <Field label="Pendidikan Terakhir" value={data.asesi.education} />
          <Field label="Pekerjaan" value={data.asesi.occupation} />
          <Field label="Telepon" value={data.asesi.phone} />
          <Field label="Kewarganegaraan" value={data.asesi.nationality} />
          <Field label="Alamat Domisili" value={data.asesi.address} full />
        </dl>
      </Section>

      <Section title="B. Data Sertifikasi">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama Skema" value={data.schemaName} />
          <Field label="Nomor Skema" value={data.schemaCode} />
          <Field label="Tujuan Asesmen" value={data.purpose} full />
        </dl>
      </Section>

      <Section title="C. Bukti Kelengkapan">
        {data.documents.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada dokumen.</p>
        ) : (
          <div className="overflow-hidden rounded border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Dokumen</th>
                  <th className="px-3 py-2 text-center font-medium">Wajib</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.documents.map((doc, index) => (
                  <tr key={`${doc.label}-${index}`} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-900">{doc.label}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{doc.required ? 'Ya' : 'Tidak'}</td>
                    <td className="px-3 py-2 text-slate-600">{doc.uploaded ? doc.status : 'Belum diunggah'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="D. Jadwal Asesmen">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Metode Pelaksanaan" value={data.schedule.mode} />
          <Field label="Tanggal Asesmen" value={data.schedule.date} />
          <Field label="Tempat Uji Kompetensi (TUK)" value={data.schedule.tuk} full />
        </dl>
      </Section>

      <div className="flex justify-end pt-2">
        <div className="w-1/2 text-center">
          <p className="text-sm text-slate-700">Asesi,</p>
          <div className="mt-3 mb-2 flex items-center justify-center">
            {data.verifyToken ? <QRCodeSVG value={verifyUrl(data.verifyToken)} size={64} /> : null}
          </div>
          <div className="border-t border-slate-400 pt-1 text-sm text-slate-900">{data.asesi.fullName || ' '}</div>
        </div>
      </div>
    </div>
  )
}
