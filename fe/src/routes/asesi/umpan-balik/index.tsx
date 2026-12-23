import { createFileRoute } from '@tanstack/react-router'
import { UmpanBalikList } from '@/components/pra-asesmen'

export const Route = createFileRoute('/asesi/umpan-balik/')({
  component: UmpanBalikPage,
})

/** Daftar Umpan Balik Asesi (FR.AK.03) untuk asesi. */
function UmpanBalikPage() {
  const { auth } = Route.useRouteContext()
  return <UmpanBalikList session={auth} />
}
