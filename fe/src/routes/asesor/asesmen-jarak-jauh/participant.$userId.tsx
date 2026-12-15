import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Check, Film, Inbox, Lock, RefreshCw, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { useParticipant } from './-hooks'
import type { CategoryGroup, RemoteJob } from '@/lib/asesmen-jarak-jauh'

export const Route = createFileRoute('/asesor/asesmen-jarak-jauh/participant/$userId')({
  component: ParticipantPage,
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

/**
 * Halaman satu peserta: video dikelompokkan per kategori drill (tongkat, borgol,
 * 12 gerakan lalu lintas) supaya asesor langsung tahu video mana milik drill mana
 * — bukan satu tumpukan campur seri. Kategori tanpa unggahan tetap tampil agar
 * terlihat bedanya "belum unggah" dengan "kategori tidak ada".
 */
function ParticipantPage() {
  const { userId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError, refetch, isFetching } = useParticipant(userId, auth)
  const [filter, setFilter] = useState<string>('')

  const categories = data?.categories ?? []
  const jobs = data?.jobs ?? []
  const seriesChips = data?.series ?? []
  // Filter bekerja pada seri (mis. SERI3), bukan kategori: asesor kadang perlu
  // menyempitkan ke satu seri setelah melihat pengelompokan kategori.
  const bySeries = (list: RemoteJob[]) => (filter ? list.filter((j) => j.declared_series === filter) : list)
  // Video dengan seri yang belum punya kategori (mis. data lama) tetap harus
  // terlihat asesor, jadi dikeluarkan dari kategori dan ditampilkan terpisah.
  const knownIds = new Set(categories.flatMap((c) => c.jobs.map((j) => j.id)))
  const unknownJobs = jobs.filter((j) => !knownIds.has(j.id))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-3">
          <Link
            to="/asesor/asesmen-jarak-jauh"
            className="mt-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> Peserta
          </Link>
          <div>
            <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <User className="h-5 w-5 text-slate-400" />
              {data?.asesi_name || 'Peserta'}
            </h1>
            <p className="text-sm text-slate-500">
              {data?.nomor_registrasi ? `No. registrasi ${data.nomor_registrasi}` : `ID peserta ${userId}`}
              {data?.application_code ? ` • ${data.application_code}` : ''}
              {data?.schema_name ? ` • ${data.schema_name}` : ''}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {data && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-sm">
            <span className="text-slate-700">
              <span className="font-semibold text-slate-900">{data.video_count}</span> video dari{' '}
              <span className="font-semibold text-slate-900">{seriesChips.length}</span> seri
            </span>
            <span className="text-slate-500">{data.done_count} selesai dianalisis</span>
            {data.processing_count > 0 && <span className="text-blue-700">{data.processing_count} diproses</span>}
            {data.pending_count > 0 && <span className="text-amber-700">{data.pending_count} menunggu antrean</span>}
            {data.failed_count > 0 && <span className="text-red-700">{data.failed_count} gagal</span>}
            <span className="text-slate-400">unggahan terakhir {formatDateTime(data.latest_upload_at)}</span>
          </CardContent>
        </Card>
      )}

      {seriesChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-slate-500">Saring seri:</span>
          <SeriesChip active={filter === ''} onClick={() => setFilter('')} label="Semua" />
          {seriesChips.map((s) => (
            <SeriesChip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.toUpperCase()} />
          ))}
        </div>
      )}

      <ListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={!isLoading && !isError && jobs.length === 0}
        loadingText="Memuat video peserta..."
        errorText="Gagal memuat video peserta."
        empty={
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">Peserta ini belum mengunggah video.</p>
          </div>
        }
      >
        <div className="space-y-4">
          {categories.map((cat) => (
            <CategorySection key={cat.code} category={cat} jobs={bySeries(cat.jobs)} />
          ))}
          {/* Job dengan seri tak dikenal tidak boleh hilang dari layar: kalau
              dihilangkan, asesor bisa mengira video tidak pernah diunggah. */}
          <UnknownSeriesSection jobs={bySeries(unknownJobs)} />
        </div>
      </ListState>
    </div>
  )
}

/** Satu bagian kategori drill: judul, status model, dan daftar videonya. */
function CategorySection({ category, jobs }: { category: CategoryGroup; jobs: RemoteJob[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-baseline gap-2">
        <CardTitle>{category.label}</CardTitle>
        <span className="text-xs text-slate-500">
          {jobs.length} video
          {category.series.length > 0 ? ` • ${category.series.map((s) => s.toUpperCase()).join(', ')}` : ''}
        </span>
        {!category.available && (
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            <Lock className="h-3 w-3" /> Belum dibuka
          </span>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {jobs.length === 0 ? (
          <div className="flex items-start gap-2 px-4 py-6 text-sm text-slate-500">
            <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
            <span>
              Belum ada video untuk {category.label}.
              {/* Alasan kategori terkunci diambil dari backend, bukan dikarang UI. */}
              {category.note ? ` ${category.note}` : ''}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {jobs.map((job) => (
              <JobLine key={job.id} job={job} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** Video dengan seri di luar katalog kategori; tetap ditampilkan agar tidak hilang. */
function UnknownSeriesSection({ jobs }: { jobs: RemoteJob[] }) {
  if (jobs.length === 0) return null
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-baseline gap-2">
        <CardTitle>Seri belum dikenali</CardTitle>
        <span className="text-xs text-slate-500">{jobs.length} video</span>
      </CardHeader>
      <CardContent className="p-0">
        <p className="px-4 pt-3 text-xs text-slate-500">
          Seri video ini tidak cocok dengan kategori drill mana pun. Periksa metadata unggahan asesi.
        </p>
        <div className="divide-y divide-slate-100">
          {jobs.map((job) => (
            <JobLine key={job.id} job={job} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function SeriesChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`rounded px-2 py-1 text-xs font-medium ${
        active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
      }`}
    >
      {label}
    </button>
  )
}

function JobLine({ job }: { job: RemoteJob }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
            {job.declared_series.toUpperCase()}
          </span>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[job.status] ?? 'bg-slate-100 text-slate-700'}`}>
            {STATUS_LABEL[job.status] ?? job.status}
          </span>
          {job.declaration_status === 'match' && <Check className="h-3.5 w-3.5 text-emerald-600" />}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Film className="h-3.5 w-3.5 text-slate-400" />
          {job.video_duration_s ? `${job.video_duration_s.toFixed(1)} detik` : 'durasi belum terbaca'}
          <span>• diunggah {formatDateTime(job.created_at)}</span>
          {job.dominant_label ? <span>• dominan {job.dominant_label}</span> : null}
        </p>
        {job.status === 'FAILED' && job.error_message ? (
          <p className="mt-1 break-words text-xs text-red-600">{job.error_message}</p>
        ) : null}
      </div>
      <a
        href={`/asesor/asesmen-jarak-jauh/${job.id}`}
        className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
      >
        Verifikasi batas <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
      </a>
    </div>
  )
}

function formatDateTime(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}
