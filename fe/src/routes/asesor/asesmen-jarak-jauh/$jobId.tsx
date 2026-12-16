import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, Check, Loader2, Play, Save, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SegmentPlayer } from '@/components/asesmen-jarak-jauh/segment-player'
import { HasilAIPanel } from '@/components/asesmen-jarak-jauh/hasil-ai-panel'
import {
  useHasilAI,
  useJob,
  useJobSummary,
  useMovements,
  useRiwayat,
  useRubrics,
  useScoreMovement,
  useVerifyBoundary,
  useVideoUrl,
} from './-hooks'
import { ApiError } from '@/lib/api'
import type { Movement } from '@/lib/asesmen-jarak-jauh'

export const Route = createFileRoute('/asesor/asesmen-jarak-jauh/$jobId')({
  component: AssessorJobPage,
})

const CONFIDENCE_LABEL = {
  RENDAH: 'Rendah — batas diragukan',
  SEDANG: 'Sedang — cukup yakin',
  TINGGI: 'Tinggi — batas jelas',
} as const

/**
 * Keadaan job gagal dimuat.
 *
 * 403 dan 404 sengaja dibedakan: 403 berarti job ada tetapi bukan wewenang
 * pemakai ini (asesor tidak ditugaskan), 404 berarti tidak ada. Menyebut
 * keduanya "tidak ditemukan" menyembunyikan bahwa penugasan yang kurang,
 * bukan datanya.
 */
function JobGagal({ error }: { error: unknown }) {
  const status = error instanceof ApiError ? error.status : undefined
  if (status === 403) {
    return (
      <Card>
        <CardContent className="space-y-1 py-8">
          <p className="text-sm font-medium text-red-700">Tidak berwenang melihat job ini.</p>
          <p className="text-xs text-slate-500">
            Asesor hanya dapat membuka job pada penugasan aktif miliknya. Minta admin menugaskan ulang bila seharusnya
            Anda yang menilai.
          </p>
        </CardContent>
      </Card>
    )
  }
  if (status === 401) {
    return <p className="py-8 text-sm text-red-600">Sesi berakhir. Silakan masuk kembali.</p>
  }
  return <p className="py-8 text-sm text-red-600">Job tidak ditemukan.</p>
}

function AssessorJobPage() {
  const { jobId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const job = useJob(jobId, auth)
  const summary = useJobSummary(jobId, auth)
  const movements = useMovements(jobId, auth)
  const videoUrl = useVideoUrl(jobId, auth)
  const verify = useVerifyBoundary(auth)
  const score = useScoreMovement(auth)

  // Hasil AI (mesin) dimuat terpisah dari penilaian asesor. Endpoint-nya
  // baca-saja dan otorisasinya ditegakkan backend, jadi frontend tidak
  // menggandakan aturan akses — cukup meneruskan galat 403 apa adanya.
  const hasilAI = useHasilAI(jobId, auth)
  const riwayat = useRiwayat(jobId, auth)

  const [tab, setTab] = useState('asesor')

  const [selected, setSelected] = useState<number | null>(null)
  const [confidence, setConfidence] = useState<'RENDAH' | 'SEDANG' | 'TINGGI'>('SEDANG')
  const [note, setNote] = useState('')
  const [indicatorScores, setIndicatorScores] = useState<Record<string, number>>({})

  const items = movements.data?.items ?? []
  const active = useMemo(() => items.find((m) => m.idx === selected) ?? null, [items, selected])

  // Rubrik dicari dari seri yang dibawa label movement (s1_g1 -> seri1).
  const activeSeries = active?.movement_id ? seriesFromLabel(active.movement_id) : undefined
  const rubrics = useRubrics(auth, activeSeries ?? undefined)
  const rubrik = useMemo(() => {
    if (!active?.movement_id) return null
    return rubrics.data?.items.find((r) => r.movement_label === active.movement_id) ?? null
  }, [rubrics.data, active])

  async function handleVerify() {
    if (!active) return
    verify.mutate({ jobId, idx: active.idx, confidence, note: note || undefined })
    setNote('')
  }

  function handleSelect(m: Movement) {
    setSelected(m.idx)
    setIndicatorScores({})
    setNote(m.boundary_note ?? '')
    setConfidence((m.boundary_confidence as 'RENDAH' | 'SEDANG' | 'TINGGI') ?? 'SEDANG')
  }

  async function handleScore() {
    if (!active || !rubrik) return
    const indicators = rubrik.indicators.map((ind) => ({
      criterion: ind.criterion,
      score: indicatorScores[ind.criterion] ?? 0,
    }))
    score.mutate({ jobId, idx: active.idx, indicators })
  }

  const previewScore = useMemo(() => {
    if (!rubrik) return null
    const totalWeight = rubrik.indicators.reduce((a, i) => a + i.weight, 0)
    if (totalWeight === 0) return null
    const sum = rubrik.indicators.reduce((a, i) => a + (indicatorScores[i.criterion] ?? 0) * i.weight, 0)
    return sum / totalWeight
  }, [rubrik, indicatorScores])

  if (job.isLoading) {
    return (
      <div className="flex items-center gap-2 py-12 text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat job…
      </div>
    )
  }
  if (job.isError || !job.data) return <JobGagal error={job.error} />

  const s = summary.data

  return (
    <div className="space-y-4">
      <div>
        <a
          href={`/asesor/asesmen-jarak-jauh/participant/${job.data.user_id}`}
          className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Semua seri peserta ini
        </a>
        <h1 className="text-lg font-semibold text-slate-900">Verifikasi Batas & Penilaian</h1>
        <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
            <User className="h-4 w-4 text-slate-400" />
            {job.data.asesi_name || 'Nama peserta belum terisi'}
          </p>
          <p className="text-xs text-slate-500">
            {job.data.application_code || job.data.application_id}
            {job.data.schema_name ? ` • ${job.data.schema_name}` : ''}
            {job.data.nomor_registrasi ? ` • No. registrasi ${job.data.nomor_registrasi}` : ''}
          </p>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {job.data.declared_series.toUpperCase()} • {s?.total_movements ?? 0} segmen gerakan •{' '}
          {s?.verified_count ?? 0} terverifikasi • {s?.scored_count ?? 0} ternilai
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="asesor">Verifikasi & Penilaian Asesor</TabsTrigger>
          <TabsTrigger value="ai">Hasil Analisis AI</TabsTrigger>
        </TabsList>

        <TabsContent value="ai" className="space-y-3">
          {/* Hasil mesin: baca-saja, tanpa kontrol verifikasi/penilaian. */}
          <HasilAIPanel
            hasil={hasilAI.data}
            riwayat={riwayat.data}
            isLoading={hasilAI.isLoading}
            isError={hasilAI.isError}
            errorStatus={hasilAI.error instanceof ApiError ? hasilAI.error.status : undefined}
            riwayatError={riwayat.isError}
            onRetry={() => void hasilAI.refetch()}
            videoURL={videoUrl.data?.video_url}
            fps={job.data.fps ?? s?.fps}
          />
        </TabsContent>

        <TabsContent value="asesor">
          <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="space-y-4">

        {s && (
          <Card>
            <CardContent className="flex items-baseline gap-2 py-4">
              <span className="text-2xl font-semibold text-slate-900">
                {s.average_score != null ? s.average_score.toFixed(2) : 'N/A'}
              </span>
              <span className="text-sm text-slate-500">/ 5.00 rata-rata</span>
              {s.has_rubric && s.rubrik_status !== 'disahkan' && (
                <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">rubrik draf</span>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Segmen Gerakan</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
              {items.map((m) => {
                const isActive = m.idx === selected
                const verified = m.boundary_source === 'VERIFIED'
                return (
                  <button
                    key={m.id}
                    onClick={() => handleSelect(m)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 ${
                      isActive ? 'bg-blue-50' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">#{m.idx}</span>
                        <span className="text-sm font-medium text-slate-900">{m.movement_id ?? '—'}</span>
                        {verified && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                      </div>
                      <p className="text-xs text-slate-500">
                        {m.start_s.toFixed(2)}s – {m.end_s.toFixed(2)}s •{' '}
                        {m.observability == null ? 'N/A' : `${(m.observability * 100).toFixed(0)}%`}
                        {m.technical_score != null ? ` • nilai ${m.technical_score.toFixed(2)}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${
                        verified ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {verified ? 'terverifikasi' : 'usulan'}
                    </span>
                  </button>
                )
              })}
              {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">Belum ada segmen.</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Panel kanan: pemutar + keputusan batas + penilaian */}
      <div className="space-y-4">
        {active ? (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Play className="h-4 w-4" /> Segmen #{active.idx} — {active.movement_id ?? '—'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {videoUrl.data ? (
                  <SegmentPlayer
                    src={videoUrl.data.video_url}
                    start={active.start_s}
                    end={active.end_s}
                    segmentKey={active.id}
                    hasPrev={active.idx > 0}
                    hasNext={active.idx < items.length - 1}
                    onPrev={() => {
                      const p = items[active.idx - 1]
                      if (p) handleSelect(p)
                    }}
                    onNext={() => {
                      const n = items[active.idx + 1]
                      if (n) handleSelect(n)
                    }}
                    caption={`Rentang ${active.start_s.toFixed(2)}s – ${active.end_s.toFixed(2)}s. Periksa apakah awal dan akhir gerakan cocok dengan batas ini.`}
                  />
                ) : (
                  <p className="text-sm text-slate-500">Memuat URL video…</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Keputusan Batas</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {active.boundary_source === 'VERIFIED' ? (
                  <p className="text-sm text-emerald-700">
                    Sudah diverifikasi ({active.boundary_confidence ?? '—'}) oleh asesor.
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {(['RENDAH', 'SEDANG', 'TINGGI'] as const).map((c) => (
                        <label key={c} className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="confidence"
                            checked={confidence === c}
                            onChange={() => setConfidence(c)}
                          />
                          {CONFIDENCE_LABEL[c]}
                        </label>
                      ))}
                    </div>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Catatan (opsional): mengapa batas ini diterima/diragukan"
                      className="min-h-[60px] w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                    />
                    <Button onClick={handleVerify} disabled={verify.isPending} className="w-full">
                      {verify.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}
                      Verifikasi Batas
                    </Button>
                    <p className="text-xs text-slate-400">
                      Hanya batas terverifikasi yang boleh dinilai. Keyakinan rendah tetap tercatat dan tidak
                      menghasilkan nilai penuh.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            {active.boundary_source === 'VERIFIED' && (
              <Card>
                <CardHeader>
                  <CardTitle>Penilaian Teknik</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!rubrik && (
                    <p className="text-xs text-amber-700">
                      Belum ada rubrik aktif untuk gerakan {active.movement_id ?? '—'} di {activeSeries ?? 'seri ini'}.
                    </p>
                  )}
                  {rubrik && rubrik.status_pengesahan !== 'disahkan' && (
                    <p className="text-xs text-amber-700">
                      Rubrik masih draf — pengesahan admin diperlukan sebelum nilai bisa disimpan.
                    </p>
                  )}
                  {rubrik && (
                    <>
                      <p className="text-sm font-medium text-slate-900">{rubrik.title}</p>
                      {rubrik.description && <p className="text-xs text-slate-500">{rubrik.description}</p>}
                      {rubrik.indicators.map((ind) => (
                        <div key={ind.criterion} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700">{ind.criterion}</span>
                            <span className="text-slate-400">bobot {(ind.weight * 100).toFixed(0)}%</span>
                          </div>
                          <div className="flex gap-1">
                            {[0, 1, 2, 3, 4, 5].map((v) => (
                              <button
                                key={v}
                                onClick={() => setIndicatorScores((p) => ({ ...p, [ind.criterion]: v }))}
                                className={`h-8 flex-1 rounded border text-xs font-medium ${
                                  indicatorScores[ind.criterion] === v
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {v}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                        <span className="text-sm text-slate-500">Nilai akhir</span>
                        <span className="text-lg font-semibold text-slate-900">
                          {previewScore != null ? previewScore.toFixed(2) : '—'}
                        </span>
                      </div>
                      <Button
                        className="w-full"
                        onClick={handleScore}
                        disabled={score.isPending || rubrik.status_pengesahan !== 'disahkan'}
                      >
                        {score.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                        Simpan Nilai
                      </Button>
                      {active.technical_score != null && (
                        <p className="text-xs text-emerald-700">
                          Sudah dinilai {active.technical_score.toFixed(2)}. Menyimpan ulang akan menimpa.
                        </p>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Pilih satu segmen di kiri untuk melihat videonya, memverifikasi batas, dan menilai.
            </CardContent>
          </Card>
        )}
          </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function seriesFromLabel(label: string): string | undefined {
  const i = label.indexOf('_')
  if (i <= 1 || label[0] !== 's') return undefined
  const digits = label.slice(1, i)
  if (!/^\d+$/.test(digits)) return undefined
  return `seri${digits}`
}