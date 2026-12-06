import type { ListFeedbackComponentParams } from './-types'

export const feedbackComponentKeys = {
  all: ['asesi-feedback-components'] as const,
  lists: () => [...feedbackComponentKeys.all, 'list'] as const,
  list: (params: ListFeedbackComponentParams = {}) => [...feedbackComponentKeys.lists(), params] as const,
  details: () => [...feedbackComponentKeys.all, 'detail'] as const,
  detail: (id: string) => [...feedbackComponentKeys.details(), id] as const,
}
