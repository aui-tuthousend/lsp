import { formatDate } from '../../asesi/permohonan/-helpers'
import type { AsesorCandidate } from '../-types'

/** Baris detail (accordion) kandidat asesor: penugasan per skema & daftar sertifikasi. */
export function AsesorCandidateDetail({ candidate }: { candidate: AsesorCandidate }) {
  return (
    <tr className="bg-slate-50/70">
      <td colSpan={6} className="px-3 py-3">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Penugasan per Skema
            </p>
            {candidate.schemes.length > 0 ? (
              <ul className="space-y-1">
                {candidate.schemes.map((scheme) => (
                  <li key={scheme.schema_id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-700">{scheme.schema_name}</span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                      {scheme.count}×
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">Belum ada penugasan.</p>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Sertifikasi</p>
            {candidate.certifications.length > 0 ? (
              <ul className="space-y-1.5">
                {candidate.certifications.map((cert) => (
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
            ) : (
              <p className="text-sm text-slate-400">Belum ada data sertifikasi.</p>
            )}
          </div>
        </div>
      </td>
    </tr>
  )
}
