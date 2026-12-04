import type { LucideIcon } from 'lucide-react'
import type { Session } from '@/lib/auth/types'

/** Role yang mengakses detail pra-asesmen. */
export type PraAsesmenRole = 'asesi' | 'asesor' | 'validator'

/** Kunci tiap dokumen/step pra-asesmen (urut sesuai alur dokumen). */
export type PraAsesmenStepKey = 'ak07' | 'ak04' | 'ak01' | 'mapa' | 'ak02' | 'ak03'

/** Kapabilitas pemakai terhadap satu step. */
export type StepCapabilities = {
  /** Form boleh diubah; `false` = mode lihat (read-only). */
  editable: boolean
  /** Boleh melakukan tanda tangan/verifikasi QR pada step ini. */
  canSign: boolean
}

/** Kapabilitas lengkap untuk seluruh step. */
export type PraAsesmenCapabilities = Record<PraAsesmenStepKey, StepCapabilities>

/** Definisi satu step wizard. */
export type PraAsesmenStep = {
  key: PraAsesmenStepKey
  title: string
  icon: LucideIcon
}

/** Props standar setiap komponen step. */
export type StepProps = {
  capabilities: StepCapabilities
  /** ID permohonan yang sedang dibuka. */
  applicationId: string
  /** Sesi login (token untuk akses API). */
  session: Session | null
}
