import { useState } from "react";
import { toast } from "sonner";
import { Search, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ListState } from "@/components/ui/list-state";
import type { Session } from "@/lib/auth/types";
import { formatDateTime } from "../../asesi/permohonan/-helpers";
import type {
  Application,
  AsesorAssignment,
} from "../../asesi/permohonan/-types";
import { useAsesorCandidates, useAssignAsesor, useSchemas } from "../-hooks";
import { AsesorCandidateRow } from "./asesor-candidate-row";
import { AssignmentStatusBadge } from "./assignment-status-badge";

/**
 * Panel plotting asesor: manager memilih asesor yang menangani permohonan yang
 * sudah disetujui admin LSP. Kandidat dibatasi pada asesor yang terafiliasi TUK
 * jadwal asesi; asesor yang kapasitas hariannya penuh ditampilkan namun tidak
 * dapat dipilih. Penugasan disimpan dengan status awal PENDING.
 */
export function AsesorAssignmentPanel({
  application,
  assignment,
  session,
}: {
  application: Application;
  assignment: AsesorAssignment | null;
  session: Session;
}) {
  const candidates = useAsesorCandidates(application.id, session);
  const schemas = useSchemas(session);
  const assign = useAssignAsesor(application.id, session);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");

  if (application.status !== "APPROVED") {
    return (
      <Card>
        <CardContent className="p-4 text-sm text-slate-500">
          Permohonan belum disetujui admin LSP sehingga asesor belum dapat
          ditugaskan.
        </CardContent>
      </Card>
    );
  }

  const rows = candidates.data?.data ?? [];
  const schemaColumns = schemas.data?.data ?? [];
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows = normalizedQuery
    ? rows.filter((row) => row.name.toLowerCase().includes(normalizedQuery))
    : rows;
  const currentName =
    assignment?.asesor_name ||
    rows.find((row) => row.user_id === assignment?.asesor_id)?.name ||
    assignment?.asesor_id;
  // Penugasan aktif (PENDING/ACCEPTED) mengunci plotting: manager tidak dapat
  // mengganti asesor sampai asesor sebelumnya menolak (status REJECTED).
  const hasActiveAssignment =
    assignment?.status === "PENDING" || assignment?.status === "ACCEPTED";

  function submit() {
    if (!selected) {
      toast.error("Pilih asesor terlebih dahulu");
      return;
    }
    assign.mutate(
      { asesor_id: selected },
      { onSuccess: () => setSelected("") },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Penugasan Asesor</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {assignment ? (
          <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm text-slate-700">
              Asesor saat ini:{" "}
              <span className="font-medium text-slate-900">{currentName}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <AssignmentStatusBadge status={assignment.status} />
              <span className="text-xs text-slate-400">
                Ditugaskan {formatDateTime(assignment.assigned_at)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Belum ada asesor yang ditugaskan untuk permohonan ini.
          </p>
        )}

        {hasActiveAssignment ? (
          <p className="text-sm text-slate-500">
            Asesor sudah ditugaskan. Penggantian asesor hanya dapat dilakukan
            setelah asesor sebelumnya menolak penugasan.
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Pilih asesor (matriks penugasan per skema)
              </p>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Cari nama asesor..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>

              <ListState
                isLoading={candidates.isLoading}
                isError={candidates.isError}
                isEmpty={rows.length === 0}
                loadingText="Memuat asesor..."
                errorText="Gagal memuat daftar asesor."
                empty={
                  <p className="text-sm text-slate-500">
                    Belum ada asesor terdaftar pada TUK jadwal permohonan ini.
                  </p>
                }
              >
                {filteredRows.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Tidak ada asesor yang cocok dengan pencarian.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="w-10 px-3 py-2" />
                          <th className="px-3 py-2 font-medium">Nama Asesor</th>
                          <th className="whitespace-nowrap px-3 py-2 text-center font-medium">
                            Penugasan (tgl)
                          </th>
                          {schemaColumns.map((schema) => (
                            <th
                              key={schema.id}
                              title={schema.name}
                              className="whitespace-nowrap px-3 py-2 text-center font-medium"
                            >
                              {schema.name}
                            </th>
                          ))}
                          <th className="w-12 px-3 py-2 text-center font-medium">
                            Info
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map((row) => (
                          <AsesorCandidateRow
                            key={row.user_id}
                            candidate={row}
                            schemas={schemaColumns}
                            selected={selected === row.user_id}
                            onSelect={() => setSelected(row.user_id)}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ListState>
            </div>

            <Button
              className="gap-1.5"
              disabled={assign.isPending || !selected}
              onClick={submit}
            >
              <UserCheck className="h-4 w-4" />
              {assign.isPending ? "Memproses..." : "Tugaskan Asesor"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
