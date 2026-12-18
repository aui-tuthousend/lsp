import type { ListTukTypeParams } from './-types'

export const tukTypeKeys = {
  all: ['tuk-types'] as const,
  lists: () => [...tukTypeKeys.all, 'list'] as const,
  list: (params: ListTukTypeParams = {}) => [...tukTypeKeys.lists(), params] as const,
  details: () => [...tukTypeKeys.all, 'detail'] as const,
  detail: (id: string) => [...tukTypeKeys.details(), id] as const,
}
