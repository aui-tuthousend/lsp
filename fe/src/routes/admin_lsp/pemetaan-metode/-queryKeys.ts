export const unitMethodKeys = {
  all: ['admin-lsp', 'unit-methods'] as const,
  schemas: () => [...unitMethodKeys.all, 'schemas'] as const,
  detail: (schemaId: string) => [...unitMethodKeys.all, schemaId] as const,
}
