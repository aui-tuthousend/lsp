import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SegmentPlayer } from '@/components/asesmen-jarak-jauh/segment-player'
import { HasilAIPanel } from '@/components/asesmen-jarak-jauh/hasil-ai-panel'
import { ApiError } from '@/lib/api'
import { useHasilAI, useJob, useJobSummary, useMovements, useRiwayat, useVideoUrl } from './-hooks'

export const Route = createFileRoute('/asesi/asesmen-jarak-jauh/$jobId')({
  component: JobDetailPage,
})

function formatSeconds(s: number) {
  const m = Math.floor(s / 60)
  const rest = (s % 60).toFixed(1)
  return m > 0 ? `${m}:${rest.padStart(4, '0')}` : `${rest}s`
}

function JobDetailPage() {
  const { jobId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const job = useJob(jobId, auth)
  const summary = useJobSummary(jobId, auth)
  const movements = useMovements(jobId, auth)
  const videoUrl = useVideoUrl(jobId, auth)
  const hasilAI = useHasilAI(jobId, auth)
  const riwayat = useRiwayat(jobId, auth)

  const [tab, setTab] = useState('segmen')
  const [selected, setSelected] = useState<number | null>(null)
  const items = movements.data?.items ?? []
  const active = useMemo(() => items.find((m) => m.idx === selected) ?? null, [items, selected])

  if (job.isLoading) {
    return (
      <div className="flex items-center gap-2 py-12 text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat job…
      </div>
    )
  }
  if (job.isError || !job.data) {
    return (
      <div className="py-8 space-y-1">
        <p className="text-sm text-red-600">Job tidak ditemukan.</p>
      </div>
    )
  }

  const j = job.data
  const s = summary.data
  const doneCount = items.filter((m) => m.boundary_source === 'VERIFIED').length

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Detail Analisis</h1>
        <p className="text-sm text-slate-500">
          {j.declared_series.toUpperCase()} • {j.status}
          {j.video_duration_s ? ` • ${j.video_duration_s.toFixed(1)} detik` : ''}
          {j.fps ? ` • ${j.fps.toFixed(0)} fps` : ''}
        </p>
      </div>

      {j.status === 'PENDING' || j.status === 'PROCESSING' ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-8">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <div>
              <p className="text-sm font-medium text-slate-900">Analisis sedang berjalan</p>
              <p className="text-xs text-slate-500">
                Video diproses sekitar 30–90 detik tergantung durasi. Halaman ini menyegarkan sendiri.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : j.status === 'FAILED' ? (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm font-medium text-red-700">Analisis gagal</p>
            <p className="mt-1 text-xs text-red-600">{j.error_message ?? 'Tidak ada keterangan.'}</p>
          </CardContent>
        </Card>
      ) : null}

      {s && (
        <Card>
          <CardHeader>
            <CardTitle>Nilai Teknik</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold text-slate-900">
                {s.average_score != null ? s.average_score.toFixed(2) : 'N/A'}
              </span>
              <span className="text-sm text-slate-500">/ 5.00</span>
            </div>
            <p className="text-xs text-slate-500">
              {s.scored_count} dari {s.verified_count} gerakan terverifikasi sudah dinilai
              {s.total_movements - s.verified_count > 0
                ? ` • ${s.total_movements - s.verified_count} gerakan belum diverifikasi asesor`
                : ''}
            </p>
            {!s.has_rubric && (
              <p className="text-xs text-amber-700">Rubrik untuk gerakan ini belum tersedia di seri ini.</p>
            )}
            {s.has_rubric && s.rubrik_status !== 'disahkan' && (
              <p className="text-xs text-amber-700">
                Rubrik masih berstatus draf — belum bisa menghasilkan nilai resmi.
              </p>
            )}
            {s.scored_count === 0 && s.verified_count > 0 && (
              <p className="text-xs text-slate-500">Asesor belum memberi nilai.</p>
            )}
          </CardContent>
        </Card>
      )}

      {active && videoUrl.data && (
        <Card>
          <CardHeader>
            <CardTitle>
              Periksa Segmen #{active.idx} — {active.movement_id ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <SegmentPlayer
              src={videoUrl.data.video_url}
              start={active.start_s}
              end={active.end_s}
              segmentKey={active.id}
              hasPrev={active.idx > 0}
              hasNext={active.idx < items.length - 1}
              onPrev={() => {
                const p = items[active.idx - 1]
                if (p) setSelected(p.idx)
              }}
              onNext={() => {
                const n = items[active.idx + 1]
                if (n) setSelected(n.idx)
              }}
              caption={`Gerakan ${active.movement_id ?? '—'} pada rentang ${active.start_s.toFixed(2)}s – ${active.end_s.toFixed(2)}s.`}
            />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <dt className="text-slate-500">Batas</dt>
              <dd className="text-slate-900">
                {active.boundary_source === 'VERIFIED' ? (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                    terverifikasi ({active.boundary_confidence ?? '—'})
                  </span>
                ) : (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                    usulan detektor — belum diperiksa asesor
                  </span>
                )}
              </dd>
              <dt className="text-slate-500">Observability</dt>
              <dd className="text-slate-900">
                {active.observability == null
                  ? 'N/A — landmark tidak cukup terlihat'
                  : `${(active.observability * 100).toFixed(0)}%`}
              </dd>
              <dt className="text-slate-500">Frame</dt>
              <dd className="text-slate-900">
                {active.start_frame} – {active.end_frame}
              </dd>
              <dt className="text-slate-500">Nilai</dt>
              <dd className="text-slate-900">
                {active.technical_score != null ? active.technical_score.toFixed(2) : '— belum dinilai'}
              </dd>
            </dl>
            {active.boundary_note && (
              <p className="text-xs text-slate-600">Catatan asesor: {active.boundary_note}</p>
            )}
            {active.indicator_scores && active.indicator_scores.length > 0 && (
              <div className="space-y-1 border-t border-slate-100 pt-2">
                <p className="text-xs font-medium text-slate-700">Rincian indikator</p>
                {active.indicator_scores.map((ind) => (
                  <div key={ind.criterion} className="flex justify-between text-xs text-slate-600">
                    <span>{ind.criterion}</span>
                    <span className="font-medium text-slate-900">{ind.score.toFixed(0)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Segmen dan Hasil Analisis</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Tabs value={tab} onValueChange={setTab} className="px-4 pb-4 pt-2">
            <TabsList>
              <TabsTrigger value="segmen">Segmen Gerakan</TabsTrigger>
              <TabsTrigger value="ai">Hasil Analisis AI</TabsTrigger>
            </TabsList>

            <TabsContent value="ai">
              {/* Asesi melihat observasi mesin atas videonya sendiri. Baca-saja:
                  tidak ada kontrol verifikasi atau penilaian di sini, karena
                  keduanya wewenang asesor. */}
              <HasilAIPanel
                hasil={hasilAI.data}
                riwayat={riwayat.data}
                isLoading={hasilAI.isLoading}
                isError={hasilAI.isError}
                errorStatus={hasilAI.error instanceof ApiError ? hasilAI.error.status : undefined}
                riwayatError={riwayat.isError}
                onRetry={() => void hasilAI.refetch()}
                videoURL={videoUrl.data?.video_url}
                fps={j.fps ?? s?.fps}
              />
            </TabsContent>

            <TabsContent value="segmen">
              <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Gerakan</th>
                  <th className="px-3 py-2">Rentang</th>
                  <th className="px-3 py-2">Batas</th>
                  <th className="px-3 py-2">Observability</th>
                  <th className="px-3 py-2">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((m) => {
                  const activeRow = m.idx === selected
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setSelected(m.idx)}
                      className={`cursor-pointer ${activeRow ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-3 py-2 text-slate-500">{m.idx}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{m.movement_id ?? '—'}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {formatSeconds(m.start_s)} – {formatSeconds(m.end_s)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs ${
                            m.boundary_source === 'VERIFIED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {m.boundary_source === 'VERIFIED' ? 'terverifikasi' : 'usulan'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {/* null = tidak terukur, BUKAN 0. */}
                        {m.observability == null ? 'N/A' : `${(m.observability * 100).toFixed(0)}%`}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {m.technical_score != null ? m.technical_score.toFixed(2) : '—'}
                      </td>
                    </tr>
                  )
                })}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                      Tidak ada segmen gerakan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
