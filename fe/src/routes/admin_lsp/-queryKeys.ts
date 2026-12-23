import type { ListQueueParams, ListSchedulingParams } from './-types'

export const adminLspKeys = {
  all: ['admin-lsp'] as const,
  queues: () => [...adminLspKeys.all, 'queue'] as const,
  queue: (params: ListQueueParams = {}) => [...adminLspKeys.queues(), params] as const,
  schedulings: () => [...adminLspKeys.all, 'scheduling'] as const,
  scheduling: (params: ListSchedulingParams = {}) => [...adminLspKeys.schedulings(), params] as const,
}
