import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ApiError } from '@/lib/api'
import { praStepService } from '@/components/pra-asesmen/-api'
import { apl01Service } from './asesi/permohonan/-service'
import { apl02Service } from './asesi/asesmen-mandiri/-service'
import type { SignatureStatus } from './asesi/permohonan/-types'

export const Route = createFileRoute('/verify/$token')({
  component: VerifyPage,
})

type VerifyState = 'checking' | 'idle' | 'submitting' | 'done' | 'already' | 'invalid' | 'error'
type VerifyKind = 'apl01' | 'apl02' | 'praasesmen'

/** Keterangan QR ini memverifikasi formulir/step apa. */
const VERIFY_LABELS: Record<VerifyKind, { title: string; target: string; form: string }> = {
  apl01: {
    title: 'Verifikasi Permohonan',
    target: 'Formulir APL-01 — Langkah 4: Jadwal Asesmen',
    form: 'Formulir APL-01',
  },
  apl02: {
    title: 'Verifikasi Asesmen Mandiri',
    target: 'Formulir APL-02 — Asesmen Mandiri',
    form: 'Formulir APL-02',
  },
  praasesmen: {
    title: 'Verifikasi Pra-Asesmen',
    target: 'Formulir Pra-Asesmen — FR.AK.07 / FR.AK.01 / FR.MAPA.01 / FR.AK.02 / FR.AK.03',
    form: 'Formulir Pra-Asesmen',
  },
}

/**
 * Laman verifikasi QR. Dibuka dari hasil scan QR (`/verify/{token}`). Token bisa
 * milik APL-01 maupun APL-02; jenisnya dideteksi dari endpoint status. Bila token
 * sudah dipakai, halaman hanya menampilkan keterangan tanpa tombol verifikasi.
 */
function VerifyPage() {
  const { token } = Route.useParams()
  const { auth } = Route.useRouteContext()
  const [state, setState] = useState<VerifyState>('checking')
  const [kind, setKind] = useState<VerifyKind>('apl01')
  const [praEntity, setPraEntity] = useState('')
  const [message, setMessage] = useState('')
  const [doneCode, setDoneCode] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!auth) return
    let active = true
    setState('checking')

    function applyStatus(status: SignatureStatus, code: string | undefined) {
      if (status === 'dipakai') {
        setMessage(code ? `Sudah diverifikasi (${code}).` : '')
        setState('already')
      } else if (status === 'menunggu') {
        setState('idle')
      } else {
        setState('invalid')
      }
    }

    void (async () => {
      try {
        const status = await apl01Service.verifyStatus(token, auth)
        if (!active) return
        setKind('apl01')
        applyStatus(status.status, status.application_code)
      } catch (error) {
        if (!active) return
        // 404/403 = bukan token APL-01 (atau role tak berhak) -> coba APL-02.
        if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 403)) {
          setState('error')
          return
        }
        try {
          const status = await apl02Service.verifyStatus(token, auth)
          if (!active) return
          setKind('apl02')
          applyStatus(status.status, status.code)
        } catch (error2) {
          if (!active) return
          if (!(error2 instanceof ApiError) || (error2.status !== 404 && error2.status !== 403)) {
            setState('error')
            return
          }
          try {
            const status = await praStepService.signatureStatus(token, auth)
            if (!active) return
            setKind('praasesmen')
            setPraEntity(status.entity)
            applyStatus(status.status as SignatureStatus, undefined)
          } catch (error3) {
            if (!active) return
            setState(error3 instanceof ApiError && error3.status === 404 ? 'invalid' : 'error')
          }
        }
      }
    })()

    return () => {
      active = false
    }
  }, [auth, token])

  async function confirm() {
    setState('submitting')
    try {
      if (kind === 'praasesmen') {
        if (praEntity === 'persetujuan_asesmen') {
          await praStepService.verifyAgreement(token, auth)
        } else if (praEntity === 'rekaman_asesmen') {
          await praStepService.verifyRecord(token, auth)
        } else if (praEntity === 'umpan_balik') {
          await praStepService.verifyFeedback(token, auth)
        } else if (praEntity === 'penyesuaian_wajar') {
          await praStepService.verifyAK07(token, auth)
        } else {
          await praStepService.verifyPlan(token, auth)
        }
      } else if (kind === 'apl02') {
        const detail = await apl02Service.verify(token, auth)
        setDoneCode(detail.assessment.code)
      } else {
        const detail = await apl01Service.verify(token, auth)
        setDoneCode(detail.application.code)
      }
      setState('done')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setMessage('')
        setState('already')
        return
      }
      setMessage(
        error instanceof ApiError && error.status === 400
          ? 'Token tidak valid atau sudah kedaluwarsa.'
          : 'Gagal memverifikasi. Silakan coba lagi.',
      )
      setState('error')
    }
  }

  const label = VERIFY_LABELS[kind]

  // Satu cabang per state, memakai early-return agar tidak berupa rantai ternary
  // bersarang di dalam JSX.
  function renderContent() {
    if (!auth) {
      return (
        <>
          <p className="text-sm text-slate-600">Anda perlu masuk untuk memverifikasi ini.</p>
          <Link
            to="/login"
            className="inline-flex h-10 w-full items-center justify-center rounded-md bg-slate-900 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Masuk
          </Link>
        </>
      )
    }

    if (state === 'checking' || state === 'submitting') {
      return (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          {state === 'submitting' ? 'Memverifikasi...' : 'Memeriksa status token...'}
        </div>
      )
    }

    if (state === 'done' || state === 'already') {
      return (
        <div className="space-y-2 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="text-sm font-medium text-slate-900">
            {state === 'done' ? 'Anda telah menyetujui' : 'Token sudah terverifikasi'}
          </p>
          {state === 'done' && doneCode ? (
            <p className="text-sm text-slate-500">{doneCode} telah diverifikasi.</p>
          ) : null}
          {state === 'already' && message ? <p className="text-sm text-slate-500">{message}</p> : null}
          <p className="text-xs text-slate-400">Anda bisa menutup halaman ini.</p>
        </div>
      )
    }

    if (state === 'invalid') {
      return (
        <div className="space-y-2 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <p className="text-sm text-rose-600">Token tidak valid atau sudah kedaluwarsa.</p>
        </div>
      )
    }

    if (state === 'error') {
      return (
        <div className="space-y-2 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <p className="text-sm text-rose-600">{message || 'Gagal memverifikasi. Silakan coba lagi.'}</p>
        </div>
      )
    }

    // state === 'idle'
    return (
      <>
        <p className="text-sm text-slate-600">
          QR ini memverifikasi seluruh data pengajuan{' '}
          <span className="font-medium text-slate-700">{label.form}</span> Anda. Tekan tombol di bawah untuk
          menyetujui dan memverifikasi.
        </p>
        <Button className="w-full gap-2" onClick={() => setConfirmOpen(true)}>
          <CheckCircle2 className="h-4 w-4" />
          Setuju &amp; Verifikasi
        </Button>
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Konfirmasi Verifikasi</DialogTitle>
              <DialogDescription>
                Apakah Anda sudah memastikan data yang Anda masukkan sudah benar?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                Batal
              </Button>
              <Button
                className="gap-2"
                onClick={() => {
                  setConfirmOpen(false)
                  void confirm()
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                Ya, Verifikasi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            {label.title}
          </CardTitle>
          <p className="text-sm text-slate-500">{label.target}</p>
        </CardHeader>
        <CardContent className="space-y-4">{renderContent()}</CardContent>
      </Card>
    </div>
  )
}
