import type { ListMasterParams } from './-types'

export const masterKeys = {
  all: ['reasonable-adjustment-masters'] as const,
  lists: () => [...masterKeys.all, 'list'] as const,
  list: (params: ListMasterParams = {}) => [...masterKeys.lists(), params] as const,
  details: () => [...masterKeys.all, 'detail'] as const,
  detail: (id: string) => [...masterKeys.details(), id] as const,
}
