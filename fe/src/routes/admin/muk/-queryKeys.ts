import type { ListMUKParams } from './-types'

export const mukKeys = {
  all: ['muk'] as const,
  lists: () => [...mukKeys.all, 'list'] as const,
  list: (params: ListMUKParams = {}) => [...mukKeys.lists(), params] as const,
  details: () => [...mukKeys.all, 'detail'] as const,
  detail: (id: string) => [...mukKeys.details(), id] as const,
}
