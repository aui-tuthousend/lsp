// View-model export APL-01 — dipakai bersama oleh pratinjau HTML (dialog) dan
// dokumen PDF (@react-pdf/renderer) agar keduanya menampilkan data yang sama.
//
// Perombakan bertahap (lihat docs/PDF_EXPORT_OVERHAUL.md): ditambah field untuk
// Formulir Permohonan resmi (email, kode pos, pendidikan formal, pekerjaan,
// nama peserta). Field yang belum tersedia di master diisi '—'.

import { DOCUMENT_STATUS_LABELS, formatDate } from '@/routes/asesi/permohonan/-helpers'
import { purposeLabel } from '@/routes/asesi/asesmen-mandiri/-helpers'
import { EDUCATION_OPTIONS } from '@/routes/asesi/profil/-store'
import type { AssessmentPurpose, ApplicationDetail } from '@/routes/asesi/permohonan/-types'
import type { AsesiOccupation, AsesiProfile } from '@/routes/asesi/profil/-types'

const EDUCATION_LABELS = new Map(EDUCATION_OPTIONS.map((option) => [option.value, option.label]))

/** Nilai kosong standar untuk field yang belum tersedia. */
const EMPTY = '—'

/** Satu baris bukti kelengkapan pada form APL-01. */
export type Apl01DocumentRow = {
  label: string
  required: boolean
  uploaded: boolean
  status: string
}

/** Data pendidikan formal terakhir (Formulir Permohonan bagian 1.b). */
export type Apl01FormalEducation = {
  institution: string
  major: string
  strata: string
  year: string
}

/** Data pekerjaan saat ini (Formulir Permohonan bagian 1.c). */
export type Apl01Occupation = {
  company: string
  position: string
  address: string
  phone: string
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
  /** Kunci tujuan asesmen untuk menandai kotak centang Formulir Permohonan. */
  purposeKey?: AssessmentPurpose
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
  /** Email asesi (Formulir Permohonan bagian 1.a). */
  email: string
  /** Kode pos alamat rumah (Formulir Permohonan bagian 1.a). */
  postalCode: string
  /** Pendidikan formal terakhir (bagian 1.b). */
  formalEducation: Apl01FormalEducation
  /** Pekerjaan saat ini (bagian 1.c). */
  occupationDetail: Apl01Occupation
  /** Nama peserta untuk strip "Nama yang akan diikutsertakan". */
  participantName: string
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
  /** Email asesi (opsional; '-' bila tidak tersedia). */
  email?: string
  /** Data pekerjaan asesi (opsional; '-' bila belum diisi). */
  occupation?: AsesiOccupation | null
  /** Map document_type_id → { label, required } dari persyaratan skema. */
  requirements: Map<string, { label: string; required: boolean }>
  tukName: string
}

/** Susun data APL-01 dari detail permohonan + profil asesi + master terkait. */
export function buildApl01FormData(ctx: Apl01BuildContext): Apl01FormData {
  const { detail, profile, schemaName, schemaCode, email, occupation, requirements, tukName } = ctx
  const schedule = detail.schedule
  const educationLabel = profile ? (EDUCATION_LABELS.get(profile.education_level) ?? profile.education_level) : EMPTY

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
    schemaName: schemaName ?? EMPTY,
    schemaCode: schemaCode ?? EMPTY,
    purpose: purposeLabel(detail.data?.purpose),
    purposeKey: detail.data?.purpose,
    asesi: {
      fullName: profile?.full_name ?? EMPTY,
      nik: profile?.nik ?? EMPTY,
      gender: profile ? (profile.is_male ? 'Laki-laki' : 'Perempuan') : EMPTY,
      birth: profile ? `${profile.birth_place || EMPTY}, ${formatDate(profile.birth_date)}` : EMPTY,
      education: educationLabel,
      occupation: profile?.occupation ?? EMPTY,
      phone: profile?.phone ?? EMPTY,
      nationality: profile?.nationality ?? EMPTY,
      address: profile
        ? profile.domicile_same_as_ktp
          ? profile.ktp_address
          : (profile.domicile_address ?? profile.ktp_address)
        : EMPTY,
    },
    email: email && email.trim() ? email : EMPTY,
    postalCode: profile?.postal_code && profile.postal_code.trim() ? profile.postal_code : EMPTY,
    formalEducation: {
      institution: EMPTY,
      major: EMPTY,
      strata: educationLabel,
      year: EMPTY,
    },
    occupationDetail: {
      company: occupation?.company_name?.trim() ? occupation.company_name : EMPTY,
      position: occupation?.position?.trim() ? occupation.position : EMPTY,
      address: occupation?.address?.trim() ? occupation.address : EMPTY,
      phone: occupation?.office_phone?.trim() ? occupation.office_phone : EMPTY,
    },
    participantName: profile?.full_name ?? EMPTY,
    documents,
    schedule: {
      mode: schedule ? (schedule.is_online ? 'Online' : 'Offline') : EMPTY,
      date: formatDate(schedule?.scheduled_date),
      tuk: tukName,
    },
    verifyToken: detail.verify_token ?? undefined,
  }
}
