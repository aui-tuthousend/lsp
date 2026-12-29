// Penilaian asesor per elemen (Sesuai / Tidak Sesuai) untuk asesmen yang sedang dibuka.
//
// Store ini adalah satu-satunya sumber kebenaran saat asesor mengubah verdict:
// setiap klik hanya memperbarui store (TANPA panggilan API). Nilai dikirim
// sekaligus lewat tombol "Simpan penilaian" (batch PUT asesor-elements).
//
// `values` menyimpan verdict berjalan (key = competency_unit_element_id),
// `baseline` menyimpan nilai terakhir yang tersimpan di server untuk mendeteksi
// perubahan (`isDirty`).

import { create } from 'zustand'

type ElementVerdictsState = {
  /** Verdict berjalan per elemen (key = competency_unit_element_id). */
  values: Record<string, boolean>
  /** Verdict terakhir yang tersimpan di server (pembanding `isDirty`). */
  baseline: Record<string, boolean>
  /** Ada perubahan yang belum disimpan. */
  isDirty: boolean
  /** Set verdict satu elemen. */
  setVerdict: (elementId: string, value: boolean) => void
  /** Gabungkan banyak verdict sekaligus (tanpa mengubah baseline). */
  setMany: (values: Record<string, boolean>) => void
  /** Setel ulang store; `values` (bila ada) jadi nilai awal + baseline. */
  reset: (values?: Record<string, boolean>) => void
}

function computeDirty(values: Record<string, boolean>, baseline: Record<string, boolean>): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(baseline)])
  for (const key of keys) {
    if (values[key] !== baseline[key]) return true
  }
  return false
}

export const useElementVerdictsStore = create<ElementVerdictsState>()((set) => ({
  values: {},
  baseline: {},
  isDirty: false,
  setVerdict: (elementId, value) =>
    set((state) => {
      const values = { ...state.values, [elementId]: value }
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
