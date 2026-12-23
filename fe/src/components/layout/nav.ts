import { Accessibility, Building2, CalendarClock, ClipboardCheck, ClipboardList, FileCheck, FileCheck2, FileSignature, FileText, FlaskConical, Home, Layers, ListChecks, MapPin, MessageSquare, ShieldCheck, UserCheck, UserCog, Users } from 'lucide-react'
import type { Role } from '@/lib/auth/types'
import { IS_PRODUCTION } from '@/lib/env'

export type NavItem = {
  label: string
  to: string
  icon: typeof Home
  roles: Role[]
}

/** Sub-kelompok item yang bisa dibuka/tutup (collapsible) di dalam sebuah section. */
export type NavGroup = {
  title: string
  icon?: typeof Home
  items: NavItem[]
}

export type NavSection = {
  title?: string
  items: NavItem[]
  /** Sub-kelompok collapsible; dipakai mis. untuk mengelompokkan menu admin per use case. */
  groups?: NavGroup[]
  /** Section hanya tampil di mode development (disembunyikan di production). */
  devOnly?: boolean
}

const ALL: Role[] = ['admin', 'admin_lsp', 'asesi', 'asesor', 'validator', 'manager_sertifikasi']

// Item "Dashboard" memakai rute '/' yang akan di-redirect ke beranda role
// (lihat homeForRole), sehingga tidak pernah ter-highlight — termasuk manager
// yang berandanya '/manager'.
const GENERAL_DASHBOARD: Role[] = ALL

export const navSections: NavSection[] = [
  {
    title: 'Umum',
    items: [
      { label: 'Dashboard', to: '/', icon: Home, roles: GENERAL_DASHBOARD },
      { label: 'Pemetaan Metode Asesmen', to: '/admin_lsp/pemetaan-metode', icon: ListChecks, roles: ['admin_lsp'] },
      { label: 'Penjadwalan Pra-Asesmen', to: '/admin_lsp/penjadwalan', icon: CalendarClock, roles: ['admin_lsp'] },
    ],
  },
  {
    title: 'Manajemen Sertifikasi',
    items: [
      { label: 'Asesi', to: '/manager/asesi', icon: UserCheck, roles: ['manager_sertifikasi'] },
      { label: 'Asesor', to: '/manager/asesor', icon: Users, roles: ['manager_sertifikasi'] },
    ],
  },
  {
    title: 'Sertifikasi',
    items: [
      { label: 'Asesmen Mandiri', to: '/asesi/asesmen-mandiri', icon: ClipboardCheck, roles: ['asesi'] },
      { label: 'Pra-Asesmen', to: '/asesi/pra-asesmen', icon: FileSignature, roles: ['asesi'] },
      { label: 'Keputusan Asesmen', to: '/asesi/keputusan-asesmen', icon: FileCheck2, roles: ['asesi'] },
      { label: 'Umpan Balik', to: '/asesi/umpan-balik', icon: MessageSquare, roles: ['asesi'] },
    ],
  },
  {
    title: 'Penugasan',
    items: [
      { label: 'Penugasan Saya', to: '/asesor/assignments', icon: ClipboardList, roles: ['asesor'] },
      { label: 'Pra-Asesmen', to: '/asesor/pra-asesmen', icon: FileSignature, roles: ['asesor'] },
      { label: 'Keputusan Asesmen', to: '/asesor/keputusan-asesmen', icon: FileCheck2, roles: ['asesor'] },
    ],
  },
  {
    title: 'Validasi',
    items: [{ label: 'Pra-Asesmen', to: '/validator/pra-asesmen', icon: FileSignature, roles: ['validator'] }],
  },
  {
    title: 'Master Data',
    items: [],
    groups: [
      {
        title: 'Organisasi & Akses',
        icon: Building2,
        items: [
          { label: 'TUK', to: '/admin/tuks', icon: Building2, roles: ['admin'] },
          { label: 'Jenis TUK', to: '/admin/tuk-types', icon: MapPin, roles: ['admin'] },
          { label: 'Asesor', to: '/admin/asesor', icon: Users, roles: ['admin'] },
          { label: 'Staff', to: '/admin/staff', icon: UserCog, roles: ['admin'] },
          { label: 'Roles', to: '/admin/roles', icon: ShieldCheck, roles: ['admin'] },
        ],
      },
      {
        title: 'Skema & Instrumen',
        icon: Layers,
        items: [
          { label: 'Skema Sertifikasi', to: '/admin/skema', icon: Layers, roles: ['admin'] },
          { label: 'Jenis Dokumen', to: '/admin/dokumen', icon: FileText, roles: ['admin'] },
          { label: 'Instrumen Asesmen (IA)', to: '/admin/instruments-assessment', icon: ListChecks, roles: ['admin'] },
          { label: 'Materi Uji Kompetensi', to: '/admin/muk', icon: FileCheck, roles: ['admin'] },
          { label: 'Metode Asesmen', to: '/admin/metode-asesmen', icon: ClipboardCheck, roles: ['admin'] },
          { label: 'Potensi Asesi', to: '/admin/asesi-potentials', icon: UserCheck, roles: ['admin'] },
        ],
      },
      {
        title: 'Formulir Pra-Asesmen',
        icon: ClipboardList,
        items: [
          { label: 'Penyesuaian Wajar (AK.07)', to: '/admin/reasonable-adjustments', icon: Accessibility, roles: ['admin'] },
          { label: 'Komponen Umpan Balik (AK.03)', to: '/admin/asesi-feedback-components', icon: MessageSquare, roles: ['admin'] },
        ],
      },
    ],
  },
  {
    title: 'Eksperimental',
    devOnly: true,
    items: [
      { label: 'Zona Eksperimental', to: '/admin_lsp/experimental', icon: FlaskConical, roles: ['admin_lsp'] },
    ],
  },
]

export function navFor(role: Role) {
  return navSections
    .filter((section) => !section.devOnly || !IS_PRODUCTION)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.roles.includes(role)),
      groups: section.groups
        ?.map((group) => ({ ...group, items: group.items.filter((item) => item.roles.includes(role)) }))
        .filter((group) => group.items.length > 0),
    }))
    .filter((section) => section.items.length > 0 || (section.groups?.length ?? 0) > 0)
}
