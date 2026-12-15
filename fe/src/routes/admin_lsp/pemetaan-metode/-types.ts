// Tipe halaman Pemetaan Metode Asesmen (Admin LSP).

/** Master metode asesmen (subset untuk pilihan pemetaan). */
export type MethodOption = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
}

/** Satu unit kompetensi skema + metode asesmen yang dipetakan padanya. */
export type UnitMethodItem = {
  competency_unit_id: string
  code: string
  title: string
  method_ids: string[]
}

/** Detail pemetaan unit->metode sebuah skema. */
export type UnitMethodDetail = {
  schema_id: string
  units: UnitMethodItem[]
  available_methods: MethodOption[]
}

/** Body PUT pemetaan unit->metode sebuah skema (set-semantik). */
export type SaveUnitMethodsBody = {
  units: { competency_unit_id: string; method_ids: string[] }[]
}
