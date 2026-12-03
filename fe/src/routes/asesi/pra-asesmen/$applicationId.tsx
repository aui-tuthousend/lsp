import { createFileRoute } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { CalendarClock, CheckCircle2, Circle, Video } from 'lucide-react'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FormStatusBadge } from '@/components/ui/form-status-badge'
import { PreviewNotice } from '@/components/ui/preview-notice'
import {
  AGREEMENT_STATEMENTS,
  PRE_ASSESSMENT_CHECKLIST,
  evidenceOptionLabel,
  type EvidenceOption,
  type FormStatus,
} from '@/lib/pra-asesmen'
import { QrPanel } from '../permohonan/-components/qr-panel'
import { formatDate } from '../asesmen-mandiri/-helpers'

export const Route = createFileRoute('/asesi/pra-asesmen/$applicationId')({
  component: PraAsesmenPage,
})

/**
 * Laman Pra-Asesmen (FR.AK.01) untuk asesi: menampilkan hasil pengisian asesor
 * (ceklis pra-asesmen + persetujuan asesmen) dan QR persetujuan yang harus
 * dipindai asesi.
 *
 * CATATAN: ini masih shell UI statis (data contoh) — belum tersambung ke
 * backend. Integrasi data/mutasi menyusul.
 */
const SAMPLE = {
  code: 'FR.AK.01-2025-0001',
  status: 'DRAFT' as FormStatus,
  zoomLink: 'https://zoom.us/j/1234567890',
  zoomDate: '2025-07-14',
  checklist: PRE_ASSESSMENT_CHECKLIST.slice(0, 6).map((item) => item.key),
  evidenceOptions: ['OBSERVASI_DEMONSTRASI', 'PORTOFOLIO'] as EvidenceOption[],
  implementationDate: '2025-07-14',
  implementationTime: '09:00',
  statements: AGREEMENT_STATEMENTS.map(() => true),
}

function PraAsesmenPage() {
  const { applicationId } = Route.useParams()
  const [showQr, setShowQr] = useState(true)

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/asesi/asesmen-mandiri" label="Kembali ke Asesmen Mandiri" className="mb-2" />
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-slate-900">Pra-Asesmen (FR.AK.01)</h1>
          <FormStatusBadge status={SAMPLE.status} />
        </div>
        <p className="text-sm text-slate-500">
          {SAMPLE.code} · Permohonan {applicationId}
        </p>
      </div>

      <PreviewNotice />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Pra-Asesmen</h2>
          <ul className="space-y-2">
            {PRE_ASSESSMENT_CHECKLIST.map((item) => {
              const checked = SAMPLE.checklist.includes(item.key)
              return (
                <li key={item.key} className="flex items-start gap-2 text-sm">
                  {checked ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span className={checked ? 'text-slate-700' : 'text-slate-400'}>{item.label}</span>
                </li>
              )
            })}
          </ul>

          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <InfoItem
              icon={<Video className="h-4 w-4 text-slate-400" />}
              label="Tautan Pertemuan"
              value={
                SAMPLE.zoomLink ? (
                  <a
                    href={SAMPLE.zoomLink}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-slate-900 underline underline-offset-2"
                  >
                    Buka tautan
                  </a>
                ) : (
                  '—'
                )
              }
            />
            <InfoItem
              icon={<CalendarClock className="h-4 w-4 text-slate-400" />}
              label="Tanggal Pertemuan"
              value={SAMPLE.zoomDate ? formatDate(SAMPLE.zoomDate) : '—'}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Persetujuan Asesmen</h2>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Metode Pengumpulan Bukti</p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE.evidenceOptions.length === 0 ? (
                <span className="text-sm text-slate-400">Belum ditentukan.</span>
              ) : (
                SAMPLE.evidenceOptions.map((option) => (
                  <span
                    key={option}
                    className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {evidenceOptionLabel(option)}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <InfoItem
              icon={<CalendarClock className="h-4 w-4 text-slate-400" />}
              label="Tanggal Pelaksanaan"
              value={SAMPLE.implementationDate ? formatDate(SAMPLE.implementationDate) : '—'}
            />
            <InfoItem label="Waktu Pelaksanaan" value={SAMPLE.implementationTime || '—'} />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">Pernyataan Persetujuan</p>
            <ul className="space-y-2">
              {AGREEMENT_STATEMENTS.map((statement, index) => (
                <li key={statement} className="flex items-start gap-2 text-sm">
                  {SAMPLE.statements[index] ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span className={SAMPLE.statements[index] ? 'text-slate-700' : 'text-slate-400'}>{statement}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <h2 className="text-base font-semibold text-slate-900">Persetujuan & Verifikasi</h2>
            <p className="text-xs text-slate-500">Formulir FR.AK.01 — Pra-Asesmen & Persetujuan Asesmen</p>
          </div>
          {showQr ? (
            <QrPanel token="sample-fr-ak-01-token" />
          ) : (
            <div className="flex justify-center">
              <Button type="button" variant="outline" onClick={() => setShowQr(true)}>
                Tampilkan QR Persetujuan
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function InfoItem({ icon, label, value }: { icon?: ReactNode; label: string; value: ReactNode }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-sm text-slate-900">{value}</p>
    </div>
  )
}
