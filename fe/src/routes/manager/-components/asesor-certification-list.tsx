import { formatDate } from '../../asesi/permohonan/-helpers'
import type { AsesorCertification } from '../-types'

/**
 * Daftar sertifikasi asesor (read-only). Dipakai bersama oleh detail kandidat
 * asesor (plotting) dan halaman directory asesor manager.
 */
export function AsesorCertificationList({ certifications }: { certifications: AsesorCertification[] }) {
  if (certifications.length === 0) {
    return <p className="text-sm text-slate-400">Belum ada data sertifikasi.</p>
  }
  return (
    <ul className="space-y-1.5">
      {certifications.map((cert) => (
        <li key={cert.id} className="text-sm">
          <span className="font-medium text-slate-800">{cert.name}</span>
          <span className="text-slate-500"> · {cert.issuer}</span>
          {cert.number ? <span className="text-slate-400"> · {cert.number}</span> : null}
          <div className="text-xs text-slate-400">
            {cert.issued_at ? `Terbit ${formatDate(cert.issued_at)}` : 'Tanpa tanggal terbit'}
            {' · '}
            {cert.expired_at ? `Berlaku s/d ${formatDate(cert.expired_at)}` : 'Tanpa masa berlaku'}
          </div>
        </li>
      ))}
    </ul>
  )
}
