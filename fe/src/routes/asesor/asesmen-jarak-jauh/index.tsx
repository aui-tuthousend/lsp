import { useEffect, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Inbox, RefreshCw, Search, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListState } from '@/components/ui/list-state'
import { useParticipants } from './-hooks'
import type { Participant } from '@/lib/asesmen-jarak-jauh'

export const Route = createFileRoute('/asesor/asesmen-jarak-jauh/')({
  component: AssessorParticipantsPage,
})

const PAGE_SIZE = 50

/** Label kategori drill; dipakai di daftar peserta & halaman peserta. */
const DRILL_LABEL: Record<string, string> = {
  tongkat: 'Drill Tongkat',
  borgol: 'Drill Borgol',
  lalulintas: '12 Gerakan Lalu Lintas',
}

function AssessorParticipantsPage() {
  const { auth } = Route.useRouteContext()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')

  // Tunda 400 ms agar setiap ketikan tidak memicu satu request.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const { data, isLoading, isError, refetch, isFetching } = useParticipants(
    { page: 1, limit: PAGE_SIZE, search: search || undefined },
    auth,
  )
  const participants = data?.data ?? []
  const total = data?.meta.total ?? 0
  const totalVideos = participants.reduce((n, p) => n + p.video_count, 0)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Asesmen Jarak Jauh — Peserta</h1>
        <p className="text-sm text-slate-500">
          Satu baris = satu peserta. Buka akun peserta untuk melihat seluruh seri yang ia unggah sekaligus,
          lalu verifikasi batas gerakan dan beri nilai teknik. Gerakan yang batasnya belum diverifikasi tidak
          boleh dinilai.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex flex-wrap items-baseline gap-2">
            Peserta Pengunggah Video
            <span className="text-xs font-normal text-slate-500">
              {total} peserta • {totalVideos} video pada halaman ini
            </span>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama peserta / no. registrasi / kode permohonan"
                className="w-80 rounded-md border border-slate-300 py-1.5 pl-8 pr-2 text-sm"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={participants.length === 0}
            className="px-4 py-8"
            loadingText="Memuat daftar peserta..."
            errorText="Gagal memuat daftar peserta."
            empty={
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Inbox className="h-8 w-8 text-slate-300" />
                <p className="text-sm text-slate-500">
                  {search
                    ? `Tidak ada peserta yang cocok dengan "${search}".`
                    : 'Belum ada peserta yang mengunggah video.'}
                </p>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Peserta</th>
                    <th className="px-4 py-2.5 font-medium">Permohonan / Skema</th>
                    <th className="px-4 py-2.5 font-medium">Drill</th>
                    <th className="px-4 py-2.5 font-medium">Seri diunggah</th>
                    <th className="px-4 py-2.5 font-medium">Video</th>
                    <th className="px-4 py-2.5 font-medium">Unggahan terakhir</th>
                    <th className="px-4 py-2.5 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {participants.map((p) => (
                    <ParticipantRow key={p.user_id} participant={p} />
                  ))}
                </tbody>
              </table>
            </div>
          </ListState>
        </CardContent>
      </Card>
    </div>
  )
}

function ParticipantRow({ participant: p }: { participant: Participant }) {
  const navigate = useNavigate()

  return (
    <tr
      className="cursor-pointer align-top hover:bg-slate-50"
      onClick={() =>
        navigate({
          to: '/asesor/asesmen-jarak-jauh/participant/$userId',
          params: { userId: p.user_id },
        })
      }
    >
      <td className="px-4 py-3">
        <div className="flex items-start gap-2">
          <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{p.asesi_name || 'Nama peserta belum terisi'}</p>
            <p className="text-xs text-slate-500">
              {p.nomor_registrasi ? `No. registrasi ${p.nomor_registrasi}` : `ID peserta ${p.user_id}`}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <p className="text-slate-700">{p.application_code || p.application_id || '—'}</p>
        <p className="text-xs text-slate-500">{p.schema_name || 'Skema belum ditetapkan'}</p>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {p.drill_categories.length === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            p.drill_categories.map((c) => (
              <span key={c} className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                {DRILL_LABEL[c] ?? c}
              </span>
            ))
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {p.series.length === 0 ? (
            <span className="text-xs text-slate-400">—</span>
          ) : (
            p.series.map((s) => (
              <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                {s.toUpperCase()}
              </span>
            ))
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        <p className="text-slate-700">{p.video_count} video</p>
        <p className="text-xs text-slate-500">
          {p.done_count} selesai
          {p.processing_count > 0 ? ` • ${p.processing_count} diproses` : ''}
          {p.pending_count > 0 ? ` • ${p.pending_count} antre` : ''}
          {p.failed_count > 0 ? ` • ${p.failed_count} gagal` : ''}
        </p>
      </td>
      <td className="px-4 py-3 text-slate-700">{formatDateTime(p.latest_upload_at)}</td>
      <td className="px-4 py-3 text-right">
        <span className="inline-flex items-center gap-1 text-sm font-medium text-blue-600">
          Buka <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </td>
    </tr>
  )
}

function formatDateTime(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}
