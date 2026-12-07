import { createFileRoute } from '@tanstack/react-router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BiodataTab } from './-components/biodata-tab'
import { CertificationTab } from './-components/certification-tab'

export const Route = createFileRoute('/asesor/profil/')({ component: ProfilAsesorPage })

/** Halaman profil asesor — biodata, tanda tangan digital, dan sertifikasi. */
function ProfilAsesorPage() {
  const { auth } = Route.useRouteContext()

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Profil Asesor</h1>
        <p className="text-sm text-slate-500">Kelola biodata, tanda tangan digital, dan sertifikasi Anda.</p>
      </div>

      <Tabs defaultValue="biodata">
        <TabsList>
          <TabsTrigger value="biodata">Biodata</TabsTrigger>
          <TabsTrigger value="sertifikasi">Sertifikasi</TabsTrigger>
        </TabsList>

        <TabsContent value="biodata">
          <BiodataTab session={auth} />
        </TabsContent>
        <TabsContent value="sertifikasi">
          <CertificationTab session={auth} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
