// Penilaian asesor per KUK (1..5) untuk asesmen yang sedang dibuka.
//
// Store ini adalah satu-satunya sumber kebenaran saat asesor mengubah nilai:
// setiap klik hanya memperbarui store (tanpa panggilan API). Nilai dikirim
// sekaligus lewat tombol "Simpan penilaian KUK" (batch PUT criteria-scores).
//
// `values` menyimpan nilai berjalan (key = competency_unit_criteria_id),
// `baseline` menyimpan nilai terakhir yang tersimpan di server untuk mendeteksi
// perubahan (`isDirty`).

import { create } from 'zustand'

type CriteriaScoresState = {
  /** Nilai berjalan per KUK (key = competency_unit_criteria_id). */
  values: Record<string, number>
  /** Nilai terakhir yang tersimpan di server (pembanding `isDirty`). */
  baseline: Record<string, number>
  /** Ada perubahan yang belum disimpan. */
  isDirty: boolean
  /** Set nilai satu KUK. */
  setScore: (criteriaId: string, score: number) => void
  /** Gabungkan banyak nilai sekaligus (tanpa mengubah baseline). */
  setMany: (values: Record<string, number>) => void
  /** Setel ulang store; `values` (bila ada) jadi nilai awal + baseline. */
  reset: (values?: Record<string, number>) => void
}

function computeDirty(values: Record<string, number>, baseline: Record<string, number>): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(baseline)])
  for (const key of keys) {
    if (values[key] !== baseline[key]) return true
  }
  return false
}

export const useCriteriaScoresStore = create<CriteriaScoresState>()((set) => ({
  values: {},
  baseline: {},
  isDirty: false,
  setScore: (criteriaId, score) =>
    set((state) => {
      const values = { ...state.values, [criteriaId]: score }
      return { values, isDirty: computeDirty(values, state.baseline) }
    }),
  setMany: (incoming) =>
    set((state) => {
      const values = { ...state.values, ...incoming }
      return { values, isDirty: computeDirty(values, state.baseline) }
    }),
  reset: (values = {}) => {
    const next = { ...values }
    return { values: next, baseline: next, isDirty: false }
  },
}))
