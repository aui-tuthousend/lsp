import { createFileRoute } from '@tanstack/react-router'
import { KeputusanAsesmenList } from '@/components/pra-asesmen'

export const Route = createFileRoute('/asesi/keputusan-asesmen/')({
  component: KeputusanAsesmenPage,
})

/** Daftar Keputusan Asesmen (rekaman FR.AK.02) untuk asesi. */
function KeputusanAsesmenPage() {
  const { auth } = Route.useRouteContext()
  return <KeputusanAsesmenList role="asesi" session={auth} />
}
