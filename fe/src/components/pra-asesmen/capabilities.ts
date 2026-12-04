import type { PraAsesmenCapabilities, PraAsesmenRole, StepCapabilities } from './types'

const READ_ONLY: StepCapabilities = { editable: false, canSign: false }

/**
 * Matriks kapabilitas per role. Kepemilikan dokumen berbeda tiap step:
 * - AK.07 penyesuaian wajar: diisi asesor.
 * - AK.04 banding: diisi asesi.
 * - AK.01 pra-asesmen: diisi asesor; asesi memindai QR persetujuan.
 * - MAPA.01–02: diisi asesor; asesi & asesor menandatangani.
 * - AK.02 rekaman: diisi asesor; asesi & asesor menandatangani.
 * - AK.03 umpan balik: diisi asesi.
 * - Validator: lihat semua (keputusan akhir ditangani panel terpisah).
 */
export const PRA_ASESMEN_CAPABILITIES: Record<PraAsesmenRole, PraAsesmenCapabilities> = {
  asesor: {
    ak07: { editable: true, canSign: false },
    ak04: READ_ONLY,
    ak01: { editable: true, canSign: true },
    mapa: { editable: true, canSign: true },
    ak02: { editable: true, canSign: true },
    ak03: READ_ONLY,
  },
  asesi: {
    ak07: READ_ONLY,
    ak04: { editable: true, canSign: false },
    ak01: { editable: false, canSign: true },
    mapa: { editable: false, canSign: true },
    ak02: { editable: false, canSign: true },
    ak03: { editable: true, canSign: false },
  },
  validator: {
    ak07: READ_ONLY,
    ak04: READ_ONLY,
    ak01: READ_ONLY,
    mapa: READ_ONLY,
    ak02: READ_ONLY,
    ak03: READ_ONLY,
  },
}
