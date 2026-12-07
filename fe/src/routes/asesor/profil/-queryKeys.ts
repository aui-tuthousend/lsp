export const asesorProfileKeys = {
  all: ['asesor-profiles'] as const,
  detail: (userId: string) => [...asesorProfileKeys.all, 'detail', userId] as const,
  certifications: (userId: string) => [...asesorProfileKeys.all, 'certifications', userId] as const,
}
