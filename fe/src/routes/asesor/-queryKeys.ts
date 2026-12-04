import type { ListAssignmentsParams } from './-types'

export const asesorKeys = {
  all: ['asesor'] as const,
  assignments: () => [...asesorKeys.all, 'assignments'] as const,
  assignment: (params: ListAssignmentsParams = {}) => [...asesorKeys.assignments(), params] as const,
}
