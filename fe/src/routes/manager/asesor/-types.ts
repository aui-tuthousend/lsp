// Tipe untuk halaman directory asesor (/manager/asesor).
//
// Memakai kembali tipe yang sudah ada (DRY):
// - Profil asesor: `AsesorProfile` dari halaman master asesor.
// - Sertifikasi: `AsesorCertification` dari tipe manager.

import type { AsesorProfile, ListAsesorParams } from '@/routes/admin/asesor/-types'
import type { AsesorCertification } from '../-types'

export type { AsesorProfile, AsesorCertification, ListAsesorParams }

/** Respons GET /asesor-profiles/{user_id}/certifications. */
export type AsesorCertificationsResponse = {
  data: AsesorCertification[]
}
