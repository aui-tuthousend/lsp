import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AlertTriangle, Search, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import { DevGenerateDialog } from './-components/dev-generate-dialog'
import { useApplications, usePurgeApplication } from './-hooks'
import type { ApplicationItem } from './-types'

export const Route = createFileRoute('/admin_lsp/experimental/')({
  component: ExperimentalZonePage,
})

/** Parameter daftar permohonan (stabil agar cache query konsisten). */
const PAGE_PARAMS = { page: 1, limit: 100 }

/**
 * Zona Eksperimental (Admin LSP): hapus permanen permohonan asesmen beserta
 * seluruh data turunannya. Hati-hati: tidak ada undo.
 */
function ExperimentalZonePage() {
  const { auth } = Route.useRouteContext()
  const { data, isLoading, isError } = useApplications(PAGE_PARAMS, auth)
  const purge = usePurgeApplication(auth)

  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<ApplicationItem | null>(null)
  const [genOpen, setGenOpen] = useState(false)

  const items = useMemo(() => data?.data ?? [], [data])
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter(
      (item) =>
        item.code.toLowerCase().includes(query) ||
        item.asesi_name.toLowerCase().includes(query) ||
        item.user_id.toLowerCase().includes(query),
    )
  }, [items, search])

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Zona Eksperimental</p>
          <p className="text-amber-700">
            Menghapus permohonan di sini bersifat <strong>permanen</strong> dan menghapus seluruh data turunannya
            (jawaban, rencana &amp; rekaman asesmen, tanda tangan QR, dokumen, dll). Tindakan tidak dapat dibatalkan.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Zona Eksperimental</h1>
          <p className="text-sm text-slate-500">Buat permohonan otomatis &amp; hapus permohonan (development).</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setGenOpen(true)} className="gap-2">
            <Sparkles className="h-4 w-4" />
            Buat Permohonan Otomatis
          </Button>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kode / nama asesi..."
              className="pl-8"
            />
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Hapus Permohonan Asesmen</h2>
          <ListState
            isLoading={isLoading}
            isError={isError}
            isEmpty={filtered.length === 0}
            loadingText="Memuat permohonan..."
            errorText="Gagal memuat daftar permohonan."
            emptyText="Tidak ada permohonan."
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2">Kode</th>
                    <th className="px-3 py-2">Nama Asesi</th>
                    <th className="px-3 py-2">APL01</th>
                    <th className="px-3 py-2">APL02</th>
                    <th className="px-3 py-2">Dibuat</th>
                    <th className="px-3 py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-3 font-mono text-xs text-slate-600">{item.code}</td>
                      <td className="px-3 py-3 text-slate-700">{item.asesi_name || item.user_id}</td>
                      <td className="px-3 py-3 text-slate-700">{item.status}</td>
                      <td className="px-3 py-3 text-slate-700">{item.apl02_status ?? '—'}</td>
                      <td className="px-3 py-3 text-slate-500">{formatDate(item.created_at)}</td>
                      <td className="px-3 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5 text-rose-600 hover:text-rose-700"
                          onClick={() => setTarget(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ListState>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
        title="Hapus permohonan ini secara permanen?"
        description={
          target ? (
            <>
              Permohonan <span className="font-mono">{target.code}</span> beserta seluruh datanya akan dihapus permanen.
              Tindakan ini tidak dapat dibatalkan.
            </>
          ) : null
        }
        confirmLabel="Hapus Permanen"
        destructive
        pending={purge.isPending}
        onConfirm={() => {
          if (!target) return
          purge.mutate(target.id, { onSuccess: () => setTarget(null) })
        }}
      />

      <DevGenerateDialog open={genOpen} onOpenChange={setGenOpen} session={auth} />
    </div>
  )
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}
