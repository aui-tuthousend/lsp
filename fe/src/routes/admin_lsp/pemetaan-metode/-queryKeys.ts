export const unitMethodKeys = {
  all: ['admin-lsp', 'unit-methods'] as const,
  schemas: () => [...unitMethodKeys.all, 'schemas'] as const,
  potentials: () => [...unitMethodKeys.all, 'potentials'] as const,
  tukTypes: () => [...unitMethodKeys.all, 'tuk-types'] as const,
  detail: (schemaId: string, potentialId: string, tukTypeId: string) =>
    [...unitMethodKeys.all, schemaId, potentialId, tukTypeId] as const,
}
