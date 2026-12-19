import { useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import type { AsesorCandidate } from "../-types";
import { AsesorCertificationList } from "./asesor-certification-list";

/**
 * Ikon info pada matriks plotting asesor: saat di-hover menampilkan tooltip
 * berisi daftar sertifikasi asesor. Tooltip dirender lewat portal (position
 * fixed) agar tidak terpotong oleh kontainer tabel yang scrollable.
 */
export function AsesorInfoTooltip({
  candidate,
}: {
  candidate: AsesorCandidate;
}) {
  // Posisi tooltip (fixed): tepi kanan & atas diselaraskan dengan ikon, sehingga
  // tooltip muncul di kiri-atas ikon dan tidak terpotong tepi bawah viewport.
  const [anchor, setAnchor] = useState<{
    right: number;
    bottom: number;
  } | null>(null);

  return (
    <>
      <button
        type="button"
        aria-label={`Info sertifikasi ${candidate.name}`}
        className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        onClick={(event) => event.stopPropagation()}
        onMouseEnter={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setAnchor({
            right: window.innerWidth - rect.right,
            bottom: window.innerHeight - rect.top + 6,
          });
        }}
        onMouseLeave={() => setAnchor(null)}
      >
        <Info className="h-4 w-4" />
      </button>
      {anchor
        ? createPortal(
            <div
              role="tooltip"
              style={{ right: anchor.right, bottom: anchor.bottom }}
              className="pointer-events-none fixed z-50 w-72 rounded-lg border border-slate-200 bg-white p-3 text-left shadow-lg"
            >
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Sertifikasi {candidate.name}
              </p>
              <AsesorCertificationList
                certifications={candidate.certifications}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
