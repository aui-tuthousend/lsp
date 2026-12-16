import type { ListAsesiProfilesParams } from './-types'

export const asesiDirectoryKeys = {
  all: ['manager', 'asesi-directory'] as const,
  lists: () => [...asesiDirectoryKeys.all, 'list'] as const,
  list: (params: ListAsesiProfilesParams = {}) => [...asesiDirectoryKeys.lists(), params] as const,
  occupation: (userId: string) => [...asesiDirectoryKeys.all, 'occupation', userId] as const,
}
