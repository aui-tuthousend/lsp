// Tipe halaman Pemetaan Metode Asesmen (Admin LSP).

/** Master metode asesmen (subset untuk pilihan pemetaan). */
export type MethodOption = {
  id: string
  code: string
  name: string
  sort_order: number
  is_active: boolean
}

/** Opsi potensi asesi (subset untuk pemilih pemetaan). */
export type PotentialOption = {
  id: string
  code: string
  label: string
}

/** Opsi jenis TUK (subset untuk pemilih pemetaan). */
export type TukTypeOption = {
  id: string
  code: string
  label: string
}

/** Satu unit kompetensi skema + metode asesmen yang dipetakan padanya. */
export type UnitMethodItem = {
  competency_unit_id: string
  code: string
  title: string
  method_ids: string[]
}

/** Detail pemetaan unit->metode untuk kombinasi (skema, potensi, jenis TUK). */
export type UnitMethodDetail = {
  schema_id: string
  potential_id: string
  tuk_type_id: string
  units: UnitMethodItem[]
  available_methods: MethodOption[]
}

/** Body PUT pemetaan unit->metode sebuah skema (set-semantik). */
export type SaveUnitMethodsBody = {
  units: { competency_unit_id: string; method_ids: string[] }[]
}
