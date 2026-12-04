import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Check, Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { BackLink } from '@/components/ui/back-link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Switch } from '@/components/ui/switch'
import { useDocumentTypes } from '@/routes/admin/dokumen/-hooks'
import { CriteriaFormDialog } from './-components/criteria-form-dialog'
import { ElementFormDialog } from './-components/element-form-dialog'
import { SchemaFormDialog } from './-components/schema-form-dialog'
import { UnitFormDialog } from './-components/unit-form-dialog'
import { useDeleteCriteria, useDeleteElement, useDeleteUnit, useReplaceRequirements, useRequirements, useSchemaTree } from './-hooks'
import type { CompetencyUnit, CompetencyUnitCriteria, CompetencyUnitElement, ElementNode, RequirementItem, UnitNode } from './-types'

export const Route = createFileRoute('/admin/skema/$schemaId')({
  component: SchemaDetailPage,
})

function SchemaDetailPage() {
  const { schemaId } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const { data: tree, isLoading, isError } = useSchemaTree(schemaId, auth)

  // Skema
  const [schemaFormOpen, setSchemaFormOpen] = useState(false)

  // Unit
  const [unitForm, setUnitForm] = useState<{ open: boolean; unit: CompetencyUnit | null }>({ open: false, unit: null })
  const [deletingUnit, setDeletingUnit] = useState<CompetencyUnit | null>(null)
  const removeUnit = useDeleteUnit(schemaId, auth)

  // Elemen
  const [elementForm, setElementForm] = useState<{ open: boolean; unitId: string; element: CompetencyUnitElement | null }>({
    open: false,
    unitId: '',
    element: null,
  })
  const [deletingElement, setDeletingElement] = useState<CompetencyUnitElement | null>(null)
  const removeElement = useDeleteElement(schemaId, auth)

  // KUK
  const [criteriaForm, setCriteriaForm] = useState<{ open: boolean; elementId: string; criteria: CompetencyUnitCriteria | null }>({
    open: false,
    elementId: '',
    criteria: null,
  })
  const [deletingCriteria, setDeletingCriteria] = useState<CompetencyUnitCriteria | null>(null)
  const removeCriteria = useDeleteCriteria(schemaId, auth)

  // Persyaratan dokumen
  const { data: docTypesData, isLoading: docTypesLoading } = useDocumentTypes({ page: 1, limit: 100 }, auth)
  const { data: requirementsData } = useRequirements(schemaId, auth)
  const replaceRequirements = useReplaceRequirements(schemaId, auth)
  const docTypes = docTypesData?.data ?? []

  // Draf editor: document_type_id -> is_required (hanya yang terceklis).
  const [draft, setDraft] = useState<Record<string, boolean>>({})
  const [draftSchemaId, setDraftSchemaId] = useState<string | null>(null)
  const baseline = useMemo(() => {
    const map: Record<string, boolean> = {}
    for (const requirement of requirementsData?.data ?? []) map[requirement.document_type_id] = requirement.is_required
    return map
  }, [requirementsData])

  // Isi draf sekali per skema, setelah data persyaratan selesai dimuat.
  useEffect(() => {
    if (requirementsData === undefined || draftSchemaId === schemaId) return
    setDraft(baseline)
    setDraftSchemaId(schemaId)
  }, [requirementsData, baseline, draftSchemaId, schemaId])

  const requirementsReady = draftSchemaId === schemaId
  const requirementsDirty = useMemo(() => {
    const draftIds = Object.keys(draft)
    const baseIds = Object.keys(baseline)
    if (draftIds.length !== baseIds.length) return true
    return draftIds.some((id) => baseline[id] !== draft[id])
  }, [draft, baseline])

  const selectedCount = Object.keys(draft).length
  const allSelected = docTypes.length > 0 && docTypes.every((docType) => docType.id in draft)

  function toggleRequirement(documentTypeId: string, checked: boolean) {
    setDraft((prev) => {
      const next = { ...prev }
      if (checked) next[documentTypeId] = true
      else delete next[documentTypeId]
      return next
    })
  }

  function setRequirementRequired(documentTypeId: string, isRequired: boolean) {
    setDraft((prev) => ({ ...prev, [documentTypeId]: isRequired }))
  }

  function saveRequirements() {
    const items: RequirementItem[] = Object.entries(draft).map(([document_type_id, is_required]) => ({ document_type_id, is_required }))
    replaceRequirements.mutate({ items })
  }

  // Pilih semua jenis dokumen; pilihan wajib/opsional yang sudah ada tetap dipertahankan.
  function selectAllRequirements() {
    setDraft((prev) => {
      const next = { ...prev }
      for (const docType of docTypes) if (!(docType.id in next)) next[docType.id] = true
      return next
    })
  }

  // Kosongkan semua pilihan (tidak ada dokumen dipersyaratkan).
  function clearAllRequirements() {
    setDraft({})
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat...
      </div>
    )
  }

  if (isError || !tree) {
    return (
      <div className="space-y-4">
        <BackLink to="/admin/skema" label="Kembali ke daftar skema" />
        <p className="text-sm text-rose-600">Gagal memuat skema sertifikasi.</p>
      </div>
    )
  }

  const units = tree.units ?? []

  /** Daftar KUK satu elemen (atau keterangan kosong). */
  function renderCriteria(criteria: CompetencyUnitCriteria[], elementId: string) {
    if (criteria.length === 0) {
      return <li className="px-3 py-2 text-xs text-slate-400">Belum ada KUK.</li>
    }
    return criteria.map((item) => (
      <li key={item.id} className="flex items-start justify-between gap-3 px-3 py-2">
        <p className="text-sm text-slate-700">
          <span className="mr-2 text-xs text-slate-400">{item.sort_order}.</span>
          {item.content}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ubah KUK"
            onClick={() => setCriteriaForm({ open: true, elementId, criteria: item })}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Hapus KUK"
            className="text-rose-600 hover:bg-rose-50"
            onClick={() => setDeletingCriteria(item)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </li>
    ))
  }

  /** Satu elemen beserta daftar KUK-nya. */
  function renderElement(element: ElementNode, unitId: string) {
    return (
      <div key={element.id} className="rounded-md border border-slate-200">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
          <div className="text-sm">
            <span className="font-medium text-slate-900">{element.title || 'Elemen'}</span>
            <span className="ml-2 text-xs text-slate-400">urutan {element.sort_order}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => setCriteriaForm({ open: true, elementId: element.id, criteria: null })}
            >
              <Plus className="h-4 w-4" />
              KUK
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ubah elemen"
              onClick={() => setElementForm({ open: true, unitId, element })}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Hapus elemen"
              className="text-rose-600 hover:bg-rose-50"
              onClick={() => setDeletingElement(element)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <ul className="divide-y divide-slate-100">{renderCriteria(element.criteria, element.id)}</ul>
      </div>
    )
  }

  /** Isi satu unit: daftar elemen atau keterangan kosong. */
  function renderUnitElements(unit: UnitNode) {
    if (unit.elements.length === 0) {
      return <p className="text-sm text-slate-500">Belum ada elemen pada unit ini.</p>
    }
    return unit.elements.map((element) => renderElement(element, unit.id))
  }

  /** Satu unit kompetensi (item akordeon). */
  function renderUnit(unit: UnitNode) {
    return (
      <AccordionItem key={unit.id} value={unit.id}>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <AccordionTrigger>
              <span className="flex flex-wrap items-baseline gap-2">
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{unit.code}</code>
                <span className="text-slate-900">{unit.title}</span>
                <span className="text-xs font-normal text-slate-400">urutan {unit.sort_order}</span>
              </span>
            </AccordionTrigger>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => setElementForm({ open: true, unitId: unit.id, element: null })}
            >
              <Plus className="h-4 w-4" />
              Elemen
            </Button>
            <Button variant="ghost" size="icon" aria-label={`Ubah unit ${unit.title}`} onClick={() => setUnitForm({ open: true, unit })}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Hapus unit ${unit.title}`}
              className="text-rose-600 hover:bg-rose-50"
              onClick={() => setDeletingUnit(unit)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <AccordionContent className="space-y-3">{renderUnitElements(unit)}</AccordionContent>
      </AccordionItem>
    )
  }

  return (
    <div className="space-y-4">
      <BackLink to="/admin/skema" label="Kembali ke daftar skema" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-slate-900">{tree.name}</h1>
            <span
              className={
                tree.is_active
                  ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700'
                  : 'rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500'
              }
            >
              {tree.is_active ? 'Aktif' : 'Tidak aktif'}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{tree.code}</code>
            {tree.schema_code ? <span className="ml-2">Nomor: {tree.schema_code}</span> : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={() => setSchemaFormOpen(true)}>
            <Pencil className="h-4 w-4" />
            Ubah Skema
          </Button>
          <Button className="gap-2" onClick={() => setUnitForm({ open: true, unit: null })}>
            <Plus className="h-4 w-4" />
            Tambah Unit
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {units.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Belum ada unit kompetensi pada skema ini.</p>
          ) : (
            <Accordion type="multiple" className="px-4">
              {units.map((unit) => renderUnit(unit))}
            </Accordion>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Dokumen Persyaratan</h2>
            <p className="text-sm text-slate-500">Centang jenis dokumen yang dipersyaratkan, lalu tandai wajib atau opsional.</p>
          </div>
          <div className="flex items-center gap-2">
            {requirementsDirty ? <span className="text-xs font-medium text-amber-600">Belum disimpan</span> : null}
            <Button
              className="gap-2"
              disabled={!requirementsReady || !requirementsDirty || replaceRequirements.isPending}
              onClick={saveRequirements}
            >
              {replaceRequirements.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {replaceRequirements.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            {docTypesLoading || !requirementsReady ? (
              <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat...
              </div>
            ) : docTypes.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                Belum ada master jenis dokumen. Tambahkan dulu di{' '}
                <Link to="/admin/dokumen" className="font-medium text-slate-900 underline">
                  Master Jenis Dokumen
                </Link>
                .
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
                  <span className="text-xs text-slate-500">
                    {selectedCount} dari {docTypes.length} dokumen dipilih
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 px-2"
                      disabled={allSelected}
                      onClick={selectAllRequirements}
                    >
                      <Check className="h-4 w-4" />
                      Pilih semua
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 px-2"
                      disabled={selectedCount === 0}
                      onClick={clearAllRequirements}
                    >
                      <X className="h-4 w-4" />
                      Kosongkan
                    </Button>
                  </div>
                </div>
                <ul className="divide-y divide-slate-100">
                  {docTypes.map((docType) => {
                    const checked = docType.id in draft
                    const isRequired = draft[docType.id] ?? true
                    return (
                      <li key={docType.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <Checkbox
                          name={`doc-type-${docType.id}`}
                          checked={checked}
                          onChange={(event) => toggleRequirement(docType.id, event.target.checked)}
                          label={
                            <span className="flex flex-wrap items-baseline gap-2">
                              <span className="font-medium text-slate-900">{docType.label}</span>
                              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{docType.code}</code>
                            </span>
                          }
                        />
                        {checked ? (
                          <div className="flex items-center gap-2">
                            <span className={isRequired ? 'text-xs font-medium text-amber-700' : 'text-xs font-medium text-slate-500'}>
                              {isRequired ? 'Wajib' : 'Opsional'}
                            </span>
                            <Switch
                              checked={isRequired}
                              onCheckedChange={(value) => setRequirementRequired(docType.id, value)}
                              aria-label={`Tandai ${docType.label} wajib`}
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Tidak dipersyaratkan</span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <SchemaFormDialog open={schemaFormOpen} onOpenChange={setSchemaFormOpen} schema={tree} session={auth} />

      <UnitFormDialog
        open={unitForm.open}
        onOpenChange={(open) => setUnitForm((prev) => ({ ...prev, open }))}
        schemaId={schemaId}
        unit={unitForm.unit}
        session={auth}
      />

      <ElementFormDialog
        open={elementForm.open}
        onOpenChange={(open) => setElementForm((prev) => ({ ...prev, open }))}
        schemaId={schemaId}
        unitId={elementForm.unitId}
        element={elementForm.element}
        session={auth}
      />

      <CriteriaFormDialog
        open={criteriaForm.open}
        onOpenChange={(open) => setCriteriaForm((prev) => ({ ...prev, open }))}
        schemaId={schemaId}
        elementId={criteriaForm.elementId}
        criteria={criteriaForm.criteria}
        session={auth}
      />

      <ConfirmDialog
        open={Boolean(deletingUnit)}
        onOpenChange={(open) => { if (!open) setDeletingUnit(null) }}
        title="Hapus Unit Kompetensi"
        description={`Yakin ingin menghapus unit "${deletingUnit?.title}"? Seluruh elemen dan KUK di dalamnya akan ikut terhapus.`}
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={removeUnit.isPending}
        onConfirm={() => {
          if (!deletingUnit) return
          removeUnit.mutate(deletingUnit.id, { onSuccess: () => setDeletingUnit(null) })
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingElement)}
        onOpenChange={(open) => { if (!open) setDeletingElement(null) }}
        title="Hapus Elemen"
        description={`Yakin ingin menghapus elemen "${deletingElement?.title || 'ini'}"? Seluruh KUK di dalamnya akan ikut terhapus.`}
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={removeElement.isPending}
        onConfirm={() => {
          if (!deletingElement) return
          removeElement.mutate(deletingElement.id, { onSuccess: () => setDeletingElement(null) })
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingCriteria)}
        onOpenChange={(open) => { if (!open) setDeletingCriteria(null) }}
        title="Hapus KUK"
        description="Yakin ingin menghapus kriteria unjuk kerja ini?"
        confirmLabel="Hapus"
        pendingLabel="Menghapus..."
        destructive
        pending={removeCriteria.isPending}
        onConfirm={() => {
          if (!deletingCriteria) return
          removeCriteria.mutate(deletingCriteria.id, { onSuccess: () => setDeletingCriteria(null) })
        }}
      />
    </div>
  )
}
