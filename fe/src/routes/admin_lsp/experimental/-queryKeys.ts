import type { ListApplicationsParams } from './-types'

export const applicationKeys = {
  all: ['admin-lsp', 'applications'] as const,
  list: (params: ListApplicationsParams = {}) => [...applicationKeys.all, params] as const,
}
