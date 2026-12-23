import type { ListMethodParams } from './-types'

export const methodKeys = {
  all: ['assessment-methods'] as const,
  lists: () => [...methodKeys.all, 'list'] as const,
  list: (params: ListMethodParams = {}) => [...methodKeys.lists(), params] as const,
  details: () => [...methodKeys.all, 'detail'] as const,
  detail: (id: string) => [...methodKeys.details(), id] as const,
  instruments: () => [...methodKeys.all, 'instruments'] as const,
  mukOptions: () => [...methodKeys.all, 'muk-options'] as const,
}
