import { praStepKeys } from '@/components/pra-asesmen/-api'
import { apl02Keys } from '@/routes/asesi/asesmen-mandiri/-queryKeys'
import { adminLspKeys } from '@/routes/admin_lsp/-queryKeys'

export type AppEvent = {
  type: string
  topic: string
  data?: Record<string, unknown>
}

export const eventInvalidation: Record<string, (event: AppEvent) => readonly (readonly unknown[])[]> = {
  'verification.scanned': (event) => [
    ['assignments'],
    ['verification', event.data?.session_id],
  ],
  'apl01.approved': () => [['apl01']],
  'apl01.verified': () => [['apl01']],
  'apl02.submitted': () => [['apl02']],
  // Persetujuan asesor juga menyesuaikan jadwal asesmen asesi (APL-01).
  'apl02.approved': () => [['apl02'], ['apl01']],
  // Admin LSP menjadwalkan zoom pra-asesmen — segarkan daftar penjadwalan,
  // detail APL-02 (asesor), dan FR.AK.01 agar jadwal zoom langsung tampil.
  'apl02.zoom_scheduled': (event) => [
    adminLspKeys.schedulings(),
    apl02Keys.details(),
    praStepKeys.agreement(String(event.data?.application_id ?? '')),
  ],
  // Satu pihak menandatangani step QR pra-asesmen (ak07/ak01/mapa/ak02/ak03) — segarkan status.
  'praasesmen.step.signed': (event) => [
    ['pra-asesmen', 'ak07', event.data?.application_id],
    ['pra-asesmen', 'agreement', event.data?.application_id],
    ['pra-asesmen', 'plan', event.data?.application_id],
    ['pra-asesmen', 'record', event.data?.application_id],
    ['pra-asesmen', 'feedback', event.data?.application_id],
    ['pra-asesmen', 'export-signatures', event.data?.application_id],
    // Daftar (list) ikut disegarkan agar status pada laman utama (Keputusan
    // Asesmen & Umpan Balik) ikut berubah tanpa reload.
    ['pra-asesmen', 'records'],
    ['pra-asesmen', 'feedbacks'],
  ],
  // Pihak lawan menyimpan draf sebuah step — segarkan tampilan tanpa reload.
  'praasesmen.form.saved': (event) => [
    ['pra-asesmen', 'ak07', event.data?.application_id],
    ['pra-asesmen', 'appeal', event.data?.application_id],
    ['pra-asesmen', 'agreement', event.data?.application_id],
    ['pra-asesmen', 'plan', event.data?.application_id],
    ['pra-asesmen', 'application-instruments', event.data?.application_id],
    ['pra-asesmen', 'application-potentials', event.data?.application_id],
    ['pra-asesmen', 'record', event.data?.application_id],
    ['pra-asesmen', 'feedback', event.data?.application_id],
  ],
  // Pra-asesmen disetujui (kedua pihak selesai) — masuk dashboard validator.
  'praasesmen.approved': (event) => [
    ['pra-asesmen'],
    ['pra-asesmen', 'agreement', event.data?.application_id],
    ['pra-asesmen', 'plan', event.data?.application_id],
  ],
  // Validator menetapkan validitas pra-asesmen — segarkan daftar & detail.
  'praasesmen.validated': (event) => [
    ['pra-asesmen'],
    ['pra-asesmen', 'detail', event.data?.application_id],
    ['pra-asesmen', 'export-signatures', event.data?.application_id],
  ],
}

// ── Registry listener imperatif ──────────────────────────────────────────────
//
// Sebagian event butuh aksi di luar invalidasi query (mis. toast + redirect).
// Komponen berlangganan lewat registry ini, sementara `useNotifications`
// (satu koneksi SSE global) yang meneruskan event ke sini — jadi tidak perlu
// membuka koneksi SSE tambahan.

export type AppEventListener = (event: AppEvent) => void

const listeners = new Map<string, Set<AppEventListener>>()

/** Berlangganan satu tipe event. Mengembalikan fungsi unsubscribe. */
export function subscribeAppEvent(type: string, listener: AppEventListener): () => void {
  const set = listeners.get(type) ?? new Set<AppEventListener>()
  set.add(listener)
  listeners.set(type, set)
  return () => {
    set.delete(listener)
    if (set.size === 0) listeners.delete(type)
  }
}

/** Teruskan event ke seluruh listener yang berlangganan tipe tersebut. */
export function emitAppEvent(event: AppEvent): void {
  listeners.get(event.type)?.forEach((listener) => listener(event))
}
