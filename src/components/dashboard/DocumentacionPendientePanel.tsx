"use client";

import { usePatientData } from "@/context/PatientDataContext";
import { textoAntiguedad } from "@/lib/documentacionPendiente";
import { formatFechaCita } from "@/lib/patientData";

export type AtencionPendiente = {
  citaId: string;
  patientId: string;
  paciente: string;
  fecha: string;
  horaInicio: string;
  tratamientos: string[];
  dias: number;
};

/** Lista de atenciones con la nota pendiente: cada renglón abre la nota de esa cita exacta,
 * con la cita ya elegida — así no hay que buscarla en la agenda. */
export default function DocumentacionPendientePanel({
  titulo,
  atenciones,
  onClose,
}: {
  titulo: string;
  atenciones: AtencionPendiente[];
  onClose: () => void;
}) {
  const { irAExpediente } = usePatientData();
  const ordenadas = [...atenciones].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">{titulo}</h3>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-7 w-7 items-center justify-center rounded-full text-ink/50 hover:bg-surface hover:text-ink"
          >
            ✕
          </button>
        </div>
        <p className="mb-4 text-xs text-ink/50">Elige la atención para abrir su nota — de la más antigua a la más reciente.</p>
        <div className="space-y-2">
          {ordenadas.map((a) => (
            <button
              key={a.citaId}
              onClick={() => {
                onClose();
                irAExpediente(a.patientId, "Notas de Evolución y Seguimiento", a.citaId);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-edge/10 bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-surface2"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">{a.paciente || "Paciente"}</div>
                <div className="truncate text-xs text-ink/40">
                  {formatFechaCita(a.fecha)} · {a.horaInicio}
                  {a.tratamientos.length > 0 ? ` · ${a.tratamientos.join(", ")}` : ""}
                </div>
              </div>
              <div className="shrink-0 text-xs text-ink/50">{textoAntiguedad(a.dias)}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
