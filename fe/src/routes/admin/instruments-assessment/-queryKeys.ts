import type { ListInstrumentParams } from './-types'

export const instrumentKeys = {
  all: ['instruments-assessment'] as const,
  lists: () => [...instrumentKeys.all, 'list'] as const,
  list: (params: ListInstrumentParams = {}) => [...instrumentKeys.lists(), params] as const,
  details: () => [...instrumentKeys.all, 'detail'] as const,
  detail: (id: string) => [...instrumentKeys.details(), id] as const,
}
