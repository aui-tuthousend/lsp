// Jawaban asesi per elemen (kompeten/belum kompeten) pada asesmen mandiri.
//
// Store ini menahan jawaban di memori agar TIDAK hilang ketika pengguna
// berpindah halaman lalu kembali (sebelum sempat disimpan ke server). Jawaban
// disimpan per `assessmentId` sehingga beberapa asesmen tidak saling menimpa.
//
// `hydrate` hanya mengisi dari server bila asesmen tersebut belum ada di store,
// sehingga perubahan yang belum disimpan tetap terjaga saat navigasi.

import { create } from 'zustand'

/** Jawaban satu asesmen: key = competency_unit_element_id, value = is_competent. */
export type ElementAnswers = Record<string, boolean | null>

type ElementAnswersState = {
  /** Jawaban per `assessmentId`. */
  byAssessment: Record<string, ElementAnswers>
  /** Ubah jawaban satu elemen. */
  setAnswer: (assessmentId: string, elementId: string, value: boolean | null) => void
  /** Isi dari server bila asesmen belum ada di store (tidak menimpa yang ada). */
  hydrate: (assessmentId: string, serverValues: ElementAnswers) => void
  /** Hapus jawaban tersimpan untuk satu asesmen. */
  clear: (assessmentId: string) => void
}

/** Objek kosong stabil agar selector tidak memicu render berulang. */
export const EMPTY_ANSWERS: ElementAnswers = {}

export const useElementAnswersStore = create<ElementAnswersState>()((set) => ({
  byAssessment: {},
  setAnswer: (assessmentId, elementId, value) =>
    set((state) => ({
      byAssessment: {
        ...state.byAssessment,
        [assessmentId]: { ...(state.byAssessment[assessmentId] ?? {}), [elementId]: value },
      },
    })),
  hydrate: (assessmentId, serverValues) =>
    set((state) =>
      state.byAssessment[assessmentId]
        ? state
        : { byAssessment: { ...state.byAssessment, [assessmentId]: { ...serverValues } } },
    ),
  clear: (assessmentId) =>
    set((state) => {
      if (!state.byAssessment[assessmentId]) return state
      const next = { ...state.byAssessment }
      delete next[assessmentId]
      return { byAssessment: next }
    }),
}))
