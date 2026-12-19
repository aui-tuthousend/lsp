import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/asesi/keputusan-asesmen/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <div>Hello "/asesi/keputusan-asesmen/"!</div>
}
