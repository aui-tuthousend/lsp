import type { ListPotentialParams } from './-types'

export const potentialKeys = {
  all: ['asesi-potentials'] as const,
  lists: () => [...potentialKeys.all, 'list'] as const,
  list: (params: ListPotentialParams = {}) => [...potentialKeys.lists(), params] as const,
  details: () => [...potentialKeys.all, 'detail'] as const,
  detail: (id: string) => [...potentialKeys.details(), id] as const,
  instruments: () => [...potentialKeys.all, 'instruments'] as const,
}
