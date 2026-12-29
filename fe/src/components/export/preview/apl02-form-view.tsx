// Pratinjau HTML read-only form APL-02 (Asesmen Mandiri) di dalam dialog export.

import { QRCodeSVG } from 'qrcode.react'
import type { ReactNode } from 'react'
import { verifyUrl } from '../models/-qr'
import type { Apl02FormData } from '../models/-apl02'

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

/** Pratinjau form APL-02 sesuai data yang akan diekspor ke PDF. */
export function Apl02FormView({ data }: { data: Apl02FormData }) {
  return (
    <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-sm font-semibold text-slate-900">FR.APL.02 — ASESMEN MANDIRI</p>
        <p className="text-xs text-slate-500">LEMBAGA SERTIFIKASI PROFESI</p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <Field label="Nomor Asesmen" value={data.code} />
        <Field label="Status" value={data.status} />
        <Field label="Nama Skema" value={data.schemaName} />
        <Field label="Nomor Skema" value={data.schemaCode} />
        <Field label="Diajukan" value={data.submittedAt} full />
      </dl>

      <Section title="Pernyataan Kompetensi per Elemen">
        {data.groups.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada elemen kompetensi.</p>
        ) : (
          <div className="space-y-4">
            {data.groups.map((group, groupIndex) => (
              <div key={groupIndex} className="space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  {group.code} — {group.title}
                </p>
                <div className="overflow-hidden rounded border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Elemen</th>
                        <th className="px-3 py-2 font-medium">Kriteria Unjuk Kerja</th>
                        <th className="px-3 py-2 font-medium">Jawaban</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.elements.map((element, index) => (
                        <tr key={`${group.code}-${index}`} className="border-t border-slate-100 align-top">
                          <td className="px-3 py-2 text-slate-900">{element.title}</td>
                          <td className="whitespace-pre-line px-3 py-2 text-slate-600">{element.criteria || '—'}</td>
                          <td className="px-3 py-2 text-slate-600">{element.answer}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Penilaian Asesor">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Rekomendasi" value={data.recommendation} />
          <Field label="Catatan Asesor" value={data.asesorNote} full />
        </dl>
      </Section>

      <div className="flex justify-between gap-6 pt-2">
        <div className="w-1/2 text-center">
          <p className="text-sm text-slate-700">Asesi,</p>
          <div className="mt-3 mb-2 flex items-center justify-center">
            {data.asesiVerifyToken ? <QRCodeSVG value={verifyUrl(data.asesiVerifyToken)} size={64} /> : null}
          </div>
          <div className="border-t border-slate-400 pt-1 text-sm text-slate-900">{data.asesiName || ' '}</div>
        </div>
        <div className="w-1/2 text-center">
          <p className="text-sm text-slate-700">Asesor,</p>
          <div className="mt-3 mb-2 flex items-center justify-center">
            {data.asesorVerifyToken ? <QRCodeSVG value={verifyUrl(data.asesorVerifyToken)} size={64} /> : null}
          </div>
          <div className="border-t border-slate-400 pt-1 text-sm text-slate-900">{data.asesorName || ' '}</div>
        </div>
      </div>
    </div>
  )
}
