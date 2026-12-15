import { useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CloudUpload, Film, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { apl01Service } from '../permohonan/-service'
import { formatDateTime } from '../permohonan/-helpers'
import { useUploadVideo, useJobs, useCategories } from './-hooks'

export const Route = createFileRoute('/asesi/asesmen-jarak-jauh/')({
  component: AsesmenJarakJauhPage,
})

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Menunggu',
  PROCESSING: 'Diproses',
  DONE: 'Selesai',
  FAILED: 'Gagal',
}

const STATUS_COLOR: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PROCESSING: 'bg-blue-100 text-blue-800',
  DONE: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-red-100 text-red-800',
}

/** Id permohonan dipakai untuk menautkan job ke permohonan asesi. */
function useActiveApplication(session: Parameters<typeof apl01Service.listMine>[1]) {
  return useQuery({
    queryKey: ['asesi', 'applications', 'mine', 'latest'],
    queryFn: () => apl01Service.listMine({ page: 1, limit: 1 }, session),
    enabled: Boolean(session),
    select: (res) => res.data?.[0] ?? null,
  })
}

function AsesmenJarakJauhPage() {
  const { auth } = Route.useRouteContext()
  const fileRef = useRef<HTMLInputElement>(null)
  const [series, setSeries] = useState<string>('seri1')
  const [drill, setDrill] = useState<string>('tongkat')
  const [file, setFile] = useState<File | null>(null)

  const application = useActiveApplication(auth)
  const upload = useUploadVideo(auth)
  const categories = useCategories(auth)
  const { data, isLoading, isError, refetch, isFetching } = useJobs({ page: 1, limit: 20 }, auth)
  const jobs = data?.data ?? []

  // Seri yang ditawarkan mengikuti kategori drill terpilih — bukan daftar tetap.
  // Kalau kategori belum punya model, serinya kosong dan unggahan dikunci.
  const drillList = categories.data?.items ?? []
  const activeDrill = drillList.find((c) => c.code === drill)
  const seriesOptions = activeDrill?.series ?? []
  const uploadLocked = Boolean(activeDrill && !activeDrill.available)

  // Kategori tanpa seri tidak bisa dipilih untuk mengunggah; pilih seri pertama
  // yang tersedia saat kategori berganti agar tidak ada seri usang yang terkirim.
  function pickDrill(code: string) {
    setDrill(code)
    const next = drillList.find((c) => c.code === code)
    setSeries(next?.series[0] ?? '')
  }

  function pickFile(event: React.ChangeEvent<HTMLInputElement>) {
    const f = event.target.files?.[0]
    if (!f) return
    if (f.size > 512 * 1024 * 1024) {
      alert('Berkas terlalu besar. Maksimal 512 MB.')
      return
    }
    setFile(f)
  }

  function submit() {
    if (!file || !application.data || !series || uploadLocked) return
    upload.mutate({ file, applicationId: application.data.id, declaredSeries: series })
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Asesmen Jarak Jauh — Latihan</h1>
        <p className="text-sm text-slate-500">
          Unggah video latihan drill Anda (tongkat, borgol, atau 12 gerakan lalu lintas). Sistem akan
          menganalisis segmen gerakan, asesor memverifikasi batas gerakan, lalu memberi nilai teknik sesuai
          rubrik yang disahkan.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Unggah Video Latihan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={drill}
              onChange={(e) => pickDrill(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm"
              aria-label="Kategori drill"
            >
              {drillList.length === 0 && <option value={drill}>Memuat kategori…</option>}
              {drillList.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                  {c.available ? '' : ' (belum dibuka)'}
                </option>
              ))}
            </select>
            <select
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              disabled={seriesOptions.length === 0}
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100 disabled:text-slate-400"
              aria-label="Seri latihan"
            >
              {seriesOptions.length === 0 && <option value="">Tidak ada seri</option>}
              {seriesOptions.map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
            <input ref={fileRef} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-matroska" onChange={pickFile} className="hidden" id="video-input" />
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
                <Film className="mr-1.5 h-4 w-4" /> Pilih Video
            </Button>
            {file && (
              <span className="text-sm text-slate-600">
                {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)
              </span>
            )}
            <Button disabled={!file || !application.data || upload.isPending || uploadLocked || !series} onClick={submit}>
              {upload.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-1.5 h-4 w-4" />}
              {upload.isPending ? 'Mengunggah…' : 'Unggah & Analisis'}
            </Button>
          </div>
          {uploadLocked && activeDrill?.note && (
            <p className="text-xs text-amber-700">{activeDrill.note}</p>
          )}
          {!application.isLoading && !application.data && (
            <p className="text-xs text-amber-700">
              Belum ada permohonan sertifikasi. Buat permohonan dulu di menu Asesmen Mandiri agar video bisa ditautkan.
            </p>
          )}
          <p className="text-xs text-slate-400">
            Format: MP4, MOV, WebM, MKV. Maksimal 512 MB. Video dikirim langsung ke penyimpanan objek.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Riwayat Analisis</CardTitle>
          <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={jobs.length === 0}
            loadingText="Memuat riwayat..."
            errorText="Gagal memuat riwayat."
            empty={
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <Film className="h-8 w-8 text-slate-300" />
                <p className="text-sm text-slate-500">Belum ada video yang dianalisis.</p>
              </div>
            }
          >
            <div className="divide-y divide-slate-100">
              {jobs.map((job) => (
                <div key={job.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[job.status] ?? 'bg-slate-100 text-slate-700'}`}>
                        {STATUS_LABEL[job.status] ?? job.status}
                      </span>
                      <span className="text-sm font-medium text-slate-900">{job.declared_series.toUpperCase()}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {job.video_duration_s ? `${job.video_duration_s.toFixed(1)} detik • ${job.fps?.toFixed(0)} fps • ` : ''}
                      {formatDateTime(job.created_at)}
                    </p>
                    {job.error_message && <p className="text-xs text-red-600">{job.error_message}</p>}
                  </div>
                  <a
                    href={`/asesi/asesmen-jarak-jauh/${job.id}`}
                    className="shrink-0 text-sm font-medium text-blue-600 hover:underline"
                  >
                    Detail
                  </a>
                </div>
              ))}
            </div>
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}
