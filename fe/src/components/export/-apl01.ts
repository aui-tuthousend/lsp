// View-model export APL-01 — dipakai bersama oleh pratinjau HTML (dialog) dan
// dokumen PDF (@react-pdf/renderer) agar keduanya menampilkan data yang sama.

import { DOCUMENT_STATUS_LABELS, formatDate } from '@/routes/asesi/permohonan/-helpers'
import { purposeLabel } from '@/routes/asesi/asesmen-mandiri/-helpers'
import { EDUCATION_OPTIONS } from '@/routes/asesi/profil/-store'
import type { ApplicationDetail } from '@/routes/asesi/permohonan/-types'
import type { AsesiProfile } from '@/routes/asesi/profil/-types'

const EDUCATION_LABELS = new Map(EDUCATION_OPTIONS.map((option) => [option.value, option.label]))

/** Satu baris bukti kelengkapan pada form APL-01. */
export type Apl01DocumentRow = {
  label: string
  required: boolean
  uploaded: boolean
  status: string
}

/** Data APL-01 yang sudah dinormalisasi untuk ditampilkan/di-export. */
export type Apl01FormData = {
  code: string
  status: string
  createdAt: string
  submittedAt: string
  schemaName: string
  schemaCode: string
  purpose: string
  asesi: {
    fullName: string
    nik: string
    gender: string
    birth: string
    education: string
    occupation: string
    phone: string
    nationality: string
    address: string
  }
  documents: Apl01DocumentRow[]
  schedule: {
    mode: string
    date: string
    tuk: string
  }
  /** Token verifikasi QR tanda tangan asesi (bila sudah menandatangani). */
  verifyToken?: string
  /** PNG data URL QR (hanya diisi pada jalur PDF; pratinjau HTML memakai verifyToken). */
  qrDataUrl?: string
}

export type Apl01BuildContext = {
  detail: ApplicationDetail
  profile?: AsesiProfile
  schemaName?: string
  schemaCode?: string
  /** Map document_type_id → { label, required } dari persyaratan skema. */
  requirements: Map<string, { label: string; required: boolean }>
  tukName: string
}

/** Susun data APL-01 dari detail permohonan + profil asesi + master terkait. */
export function buildApl01FormData(ctx: Apl01BuildContext): Apl01FormData {
  const { detail, profile, schemaName, schemaCode, requirements, tukName } = ctx
  const schedule = detail.schedule

  const documents = detail.documents.map((doc) => {
    const requirement = requirements.get(doc.document_type_id)
    return {
      label: requirement?.label ?? doc.document_type_id,
      required: requirement?.required ?? false,
      uploaded: Boolean(doc.file_url),
      status: DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status,
    }
  })

  return {
    code: detail.application.code,
    status: detail.application.status,
    createdAt: formatDate(detail.application.created_at),
    submittedAt: formatDate(detail.application.submitted_at),
    schemaName: schemaName ?? '—',
    schemaCode: schemaCode ?? '—',
    purpose: purposeLabel(detail.data?.purpose),
    asesi: {
      fullName: profile?.full_name ?? '—',
      nik: profile?.nik ?? '—',
      gender: profile ? (profile.is_male ? 'Laki-laki' : 'Perempuan') : '—',
      birth: profile ? `${profile.birth_place || '—'}, ${formatDate(profile.birth_date)}` : '—',
      education: profile ? (EDUCATION_LABELS.get(profile.education_level) ?? profile.education_level) : '—',
      occupation: profile?.occupation ?? '—',
      phone: profile?.phone ?? '—',
      nationality: profile?.nationality ?? '—',
      address: profile
        ? profile.domicile_same_as_ktp
          ? profile.ktp_address
          : (profile.domicile_address ?? profile.ktp_address)
        : '—',
    },
    documents,
    schedule: {
      mode: schedule ? (schedule.is_online ? 'Online' : 'Offline') : '—',
      date: formatDate(schedule?.scheduled_date),
      tuk: tukName,
    },
    verifyToken: detail.verify_token ?? undefined,
  }
}
