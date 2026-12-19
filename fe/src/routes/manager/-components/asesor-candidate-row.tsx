import type { AsesorCandidate, SchemaOption } from "../-types";
import { AsesorInfoTooltip } from "./asesor-info-tooltip";

/**
 * Baris matriks plotting asesor: radio pemilihan, jumlah penugasan aktif pada
 * tanggal jadwal (kolom "Penugasan (tgl)"), jumlah penugasan aktif per skema
 * (satu kolom per skema), dan ikon info (tooltip sertifikasi). Baris dengan
 * kapasitas harian penuh ditandai "Penuh" dan tidak dapat dipilih.
 */
export function AsesorCandidateRow({
  candidate,
  schemas,
  selected,
  onSelect,
}: {
  candidate: AsesorCandidate;
  schemas: SchemaOption[];
  selected: boolean;
  onSelect: () => void;
}) {
  const countLabel =
    candidate.daily_assignment_limit > 0
      ? `${candidate.assigned_count}/${candidate.daily_assignment_limit}`
      : `${candidate.assigned_count}`;

  return (
    <tr
      className={
        candidate.disabled ? "opacity-60" : "cursor-pointer hover:bg-slate-50"
      }
      onClick={() => {
        if (!candidate.disabled) onSelect();
      }}
    >
      <td className="px-3 py-2">
        <input
          type="radio"
          name="asesor"
          value={candidate.user_id}
          checked={selected}
          disabled={candidate.disabled}
          onChange={onSelect}
        />
      </td>
      <td className="px-3 py-2 font-medium text-slate-900">
        <span className="whitespace-nowrap">{candidate.name}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-center text-slate-700">
        {countLabel}
        {candidate.disabled ? (
          <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700">
            Penuh
          </span>
        ) : null}
      </td>
      {schemas.map((schema) => {
        const count =
          candidate.schemes.find((scheme) => scheme.schema_id === schema.id)
            ?.count ?? 0;
        return (
          <td key={schema.id} className="px-3 py-2 text-center text-slate-700">
            {count > 0 ? count : <span className="text-slate-300">—</span>}
          </td>
        );
      })}
      <td className="px-3 py-2 text-center">
        <AsesorInfoTooltip candidate={candidate} />
      </td>
    </tr>
  );
}
