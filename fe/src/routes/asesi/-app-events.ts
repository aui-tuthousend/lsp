import { toast } from 'sonner'
import { useAppEvent } from '@/lib/sse/use-app-event'

/** Setup event app-level untuk role asesi. Dipasang lewat prop `useAppEvents` AppShell. */
export function useAsesiAppEvents() {
  useAppEvent('praasesmen.validated', (event) => {
    if (event.data?.valid === false) {
      toast.error('Pra-asesmen ditolak validator — silakan revisi AK.07 & AK.01 lalu tanda tangani ulang')
    } else {
      toast.success('Pra-asesmen telah divalidasi')
    }
  })
}
