import type { ListApplicationsParams } from './-types'

export const applicationKeys = {
  all: ['admin-lsp', 'applications'] as const,
  list: (params: ListApplicationsParams = {}) => [...applicationKeys.all, params] as const,
}

export const devKeys = {
  all: ['admin-lsp', 'dev'] as const,
  asesi: () => [...devKeys.all, 'asesi'] as const,
  asesorCandidates: (tukId: string) => [...devKeys.all, 'asesor-candidates', tukId] as const,
  schemas: () => [...devKeys.all, 'schemas'] as const,
  tukTypes: () => [...devKeys.all, 'tuk-types'] as const,
  tuks: () => [...devKeys.all, 'tuks'] as const,
}
