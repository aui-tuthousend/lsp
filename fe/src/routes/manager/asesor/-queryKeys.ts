import type { ListAsesorParams } from './-types'

export const asesorDirectoryKeys = {
  all: ['manager', 'asesor-directory'] as const,
  lists: () => [...asesorDirectoryKeys.all, 'list'] as const,
  list: (params: ListAsesorParams = {}) => [...asesorDirectoryKeys.lists(), params] as const,
  certifications: (userId: string) => [...asesorDirectoryKeys.all, 'certifications', userId] as const,
}
