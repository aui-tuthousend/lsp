import { useState } from 'react'
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ListState } from '@/components/ui/list-state'
import type { Session } from '@/lib/auth/types'
import { useCertifications, useDeleteCertification } from '../-hooks'
import type { AsesorCertification } from '../-types'
import { CertificationFormDialog } from './certification-form-dialog'

/** Tampilkan tanggal ISO (YYYY-MM-DD) sebagai DD/MM/YYYY; '—' bila kosong. */
function formatDate(value?: string | null): string {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

/** Tab "Sertifikasi" — CRUD sertifikasi milik asesor. */
export function CertificationTab({ session }: { session: Session | null }) {
  const userId = session?.id ?? ''
  const query = useCertifications(userId, session)
  const remove = useDeleteCertification(session)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AsesorCertification | null>(null)
  const [deleting, setDeleting] = useState<AsesorCertification | null>(null)

  const items = query.data?.data ?? []

  function openCreate() {
    setEditing(null)
    setDialogOpen(true)
  }

  function openEdit(cert: AsesorCertification) {
    setEditing(cert)
    setDialogOpen(true)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Sertifikasi</CardTitle>
            <p className="mt-1 text-xs text-slate-500">Daftar sertifikasi/skema yang Anda miliki.</p>
          </div>
          <Button type="button" size="sm" className="gap-1.5" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Tambah
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        <ListState
          isLoading={query.isLoading}
          isError={query.isError}
          isEmpty={items.length === 0}
          loadingText="Memuat sertifikasi..."
          errorText="Gagal memuat sertifikasi."
          emptyText="Belum ada sertifikasi."
        >
          <div className="grid gap-3">
            {items.map((cert) => (
              <div
                key={cert.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium text-slate-900">{cert.name}</p>
                  <p className="text-sm text-slate-600">{cert.issuer}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    {cert.number ? <span>No. {cert.number}</span> : null}
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDate(cert.issued_at)} – {formatDate(cert.expired_at)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => openEdit(cert)}>
                    <Pencil className="h-4 w-4" />
                    Ubah
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-rose-600 hover:bg-rose-50"
                    onClick={() => setDeleting(cert)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Hapus
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ListState>
      </CardContent>

      <CertificationFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        userId={userId}
        certification={editing}
        session={session}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Hapus sertifikasi?"
        description={deleting ? `Sertifikasi "${deleting.name}" akan dihapus permanen.` : undefined}
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate({ userId, certId: deleting.id }, { onSettled: () => setDeleting(null) })
        }}
      />
    </Card>
  )
}
