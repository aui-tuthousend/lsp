import type { ListPraAsesmenParams } from './-types'

export const praAsesmenKeys = {
  all: ['pra-asesmen'] as const,
  lists: () => [...praAsesmenKeys.all, 'list'] as const,
  list: (params: ListPraAsesmenParams = {}) => [...praAsesmenKeys.lists(), params] as const,
  detail: (applicationId: string) => [...praAsesmenKeys.all, 'detail', applicationId] as const,
}
