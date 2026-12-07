"use client";

/** Historial de Notas de Evolución — muestra v1 (PSOAP, formato original,
 * nunca reinterpretado) y v2 ("Registrar atención de hoy") en una sola
 * lista, con los borradores v2 separados visiblemente de las notas
 * firmadas: un borrador nunca se presenta como si ya formara parte del
 * expediente clínico definitivo. */

import { useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { identidadDoctorDe } from "@/lib/patientData";
import {
  elaboracionDeNota,
  esNotaAdministrativa,
  esNotaV2,
  motivoNotaAdministrativaLabel,
  textoElaboracionNota,
  type NotaEvolucionAdministrativa,
  type NotaEvolucionAny,
  type NotaEvolucionV2,
} from "@/lib/notasEvolucion";
import { generarNarrativa } from "@/lib/notaNarrativa";
import type { DiagnosticoPaciente } from "@/lib/notasEvolucion";
import { razonNoAsistenciaLabel } from "@/lib/noAsistencia";
import type { NotaEvolucion } from "@/lib/patientData";

/** Fecha + hora de una entrada del historial — antes solo se mostraba la
 * fecha, y dos notas del mismo día (ej. dos intentos por un conflicto de
 * sincronización) eran indistinguibles sin abrir cada una. */
function formatFechaHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString("es-MX")} · ${d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`;
}

/** Fecha real de GUARDADO (firma) de una nota v2 — no cuándo se empezó a
 * escribir (creadoEn), sino cuándo quedó realmente firmada. `firmadoEn` es
 * el único campo de toda la app que usa un Timestamp de servidor real de
 * Firestore en vez de un ISO string (ver notasEvolucion.ts) — necesita su
 * propio manejo: llega como un objeto del SDK cliente (con .toDate()), o
 * momentáneamente ausente justo después de firmar mientras el servidor
 * todavía no resuelve el sentinel (por eso el `?? null`, para caer a otro
 * campo en vez de mostrar una fecha en blanco). */
function formatFirmadoEn(firmadoEn: unknown): string | null {
  if (
    firmadoEn &&
    typeof firmadoEn === "object" &&
    "toDate" in firmadoEn &&
    typeof (firmadoEn as { toDate: unknown }).toDate === "function"
  ) {
    return formatFechaHora((firmadoEn as { toDate: () => Date }).toDate().toISOString());
  }
  return null;
}

const psoapCampos = [
  { key: "presentacion" as const, letra: "P", label: "Presentación" },
  { key: "subjetivo" as const, letra: "S", label: "Subjetivo" },
  { key: "objetivo" as const, letra: "O", label: "Objetivo" },
  { key: "analisis" as const, letra: "A", label: "Análisis" },
  { key: "pronostico" as const, letra: "P", label: "Pronóstico" },
];

const estadoBadge: Record<NotaEvolucionV2["estado"], { texto: string; clase: string }> = {
  borrador: { texto: "Borrador — pendiente de revisión y firma", clase: "bg-warning/15 text-warning" },
  lista_revision: { texto: "Lista para revisión", clase: "bg-accent/15 text-accent" },
  firmada: { texto: "Firmada", clase: "bg-success/15 text-success" },
  con_aclaracion: { texto: "Con aclaración", clase: "bg-accent/15 text-accent" },
};

function TarjetaBorrador({ nota, onContinuar }: { nota: NotaEvolucionV2; onContinuar: () => void }) {
  return (
    <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-warning">
          {estadoBadge[nota.estado].texto}
        </span>
        <span className="text-xs text-ink/40">Última edición {new Date(nota.actualizadoEn).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      <p className="mt-1 text-sm font-medium text-ink">
        {nota.detalleProcedimiento?.actividadRealizada || "Sin actividad registrada todavía"}
      </p>
      <button onClick={onContinuar} className="mt-2 text-xs font-semibold text-accent hover:underline">
        Continuar →
      </button>
    </div>
  );
}

const MOTIVOS_ACLARACION = ["Error de captura", "Dato omitido", "Información adicional", "Otro"] as const;

/** Una nota firmada no se edita: lo que falte o esté mal se corrige agregando una aclaración con fecha y autor
 * (NOM-004). La nota original queda tal cual. */
function AgregarAclaracion({ patientId, notaId }: { patientId: string; notaId: string }) {
  const { agregarAclaracionNota } = usePatientData();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState<string>(MOTIVOS_ACLARACION[0]);
  const [contenido, setContenido] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const guardar = async () => {
    if (!contenido.trim()) {
      setError("Escribe qué quieres aclarar.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await agregarAclaracionNota(patientId, notaId, { motivo, contenido: contenido.trim() });
      setAbierto(false);
      setContenido("");
      setMotivo(MOTIVOS_ACLARACION[0]);
    } catch {
      setError("No se pudo guardar la aclaración. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  if (!abierto) {
    return (
      <button onClick={() => setAbierto(true)} className="mt-3 text-xs font-semibold text-accent hover:underline">
        + Agregar aclaración
      </button>
    );
  }
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-edge/10 bg-ink/[0.03] p-3">
      <p className="text-xs text-ink/50">La nota firmada no cambia: tu aclaración se agrega debajo con tu nombre y la fecha.</p>
      <select
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        className="w-full rounded-lg border border-edge/15 bg-surface px-3 py-2 text-sm text-ink"
        aria-label="Motivo de la aclaración"
      >
        {MOTIVOS_ACLARACION.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <textarea
        value={contenido}
        onChange={(e) => setContenido(e.target.value)}
        rows={3}
        placeholder="Qué quieres aclarar o corregir"
        className="w-full rounded-lg border border-edge/15 bg-surface px-3 py-2 text-sm text-ink"
        aria-label="Texto de la aclaración"
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          onClick={guardar}
          disabled={guardando}
          className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar aclaración"}
        </button>
        <button
          onClick={() => {
            setAbierto(false);
            setError("");
          }}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-ink/60 hover:bg-ink/5"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function TarjetaFirmadaV2({ nota, patientId, diagnosticosCatalogo }: { nota: NotaEvolucionV2; patientId: string; diagnosticosCatalogo: DiagnosticoPaciente[] }) {
  // Notas firmadas ANTES de que la generación de narrativa se activara al
  // firmar se quedaron con `narrativa.texto` vacío — en vez de mostrar una
  // tarjeta ilegible (solo fecha/médico/estatus), se calcula la narrativa
  // al vuelo para mostrarla (nunca se persiste ni se reescribe la nota
  // firmada — sería tocar un documento inmutable). Notas nuevas ya traen
  // la narrativa guardada de fábrica.
  const narrativaTexto = nota.narrativa.texto || generarNarrativa(nota, { diagnosticosCatalogo });
  const organosDentales = nota.detalleProcedimiento?.organosDentales ?? nota.encabezado.organosDentales;
  // Cuándo se guardó de verdad (se firmó), no cuándo se empezó a escribir —
  // si por lo que sea `firmadoEn` todavía no resuelve, cae a la última
  // modificación conocida en vez de dejar la fecha en blanco.
  const fechaGuardado = formatFirmadoEn(nota.firmadoEn) ?? formatFechaHora(nota.actualizadoEn);
  // Quién elaboró la nota (NOM-004): lo congelado al firmar; en notas anteriores, la identidad actual del médico.
  const { recursos } = usePatientData();
  const elaboracion = elaboracionDeNota(nota, identidadDoctorDe(nota.encabezado.medico, recursos));
  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/40">
        <span>
          <span className="font-medium text-ink/70">{fechaGuardado}</span> · {nota.encabezado.medico || "Sin médico registrado"}
        </span>
        <span className="flex items-center gap-1.5">
          {nota.estadoFinal?.chips.includes("incidente") && (
            <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-danger">Incidente</span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${estadoBadge[nota.estado].clase}`}>
            {nota.estado === "con_aclaracion" ? "Con aclaración" : "Firmada"}
          </span>
        </span>
      </div>
      {nota.estadoFinal?.chips.includes("incidente") && nota.estadoFinal.incidente?.queOcurrio && (
        <div className="mt-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-ink/80">
          <p>
            <span className="font-semibold text-danger">Qué ocurrió:</span> {nota.estadoFinal.incidente.queOcurrio}
          </p>
          {nota.estadoFinal.incidente.seguimientoRequerido && (
            <p className="mt-0.5">
              <span className="font-semibold text-danger">Seguimiento:</span> {nota.estadoFinal.incidente.seguimientoRequerido}
            </p>
          )}
        </div>
      )}
      {nota.detalleProcedimiento?.actividadRealizada && (
        <p className="mt-2 text-sm font-medium text-ink">
          {nota.detalleProcedimiento.actividadRealizada}
          {organosDentales.length > 0 && ` · OD ${organosDentales.join(", ")}`}
        </p>
      )}
      {narrativaTexto ? (
        <p className="mt-1 whitespace-pre-line text-sm text-ink/70">{narrativaTexto}</p>
      ) : (
        <p className="mt-1 text-sm italic text-ink/40">Esta nota no tiene contenido adicional capturado.</p>
      )}
      {elaboracion && (
        <p className="mt-3 border-t border-edge/10 pt-2 text-xs text-ink/50">
          <span className="font-medium text-ink/70">Elaboró:</span> {textoElaboracionNota(elaboracion)}
          {!elaboracion.cedulaProfesional && !elaboracion.congelada && (
            <span className="block text-warning">Captura la cédula del médico en Administración → Médicos y Recetas para que aparezca en sus notas.</span>
          )}
        </p>
      )}
      {nota.aclaraciones.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-edge/10 pt-2">
          {nota.aclaraciones.map((a) => (
            <div key={a.id} className="text-xs text-ink/60">
              <span className="font-medium text-ink/80">Aclaración ({a.motivo}):</span> {a.contenido}
              <span className="block text-ink/40">{a.autorNombre} · {new Date(a.fecha).toLocaleString("es-MX")}</span>
            </div>
          ))}
        </div>
      )}
      <AgregarAclaracion patientId={patientId} notaId={nota.id} />
    </div>
  );
}

function TarjetaAdministrativa({ nota }: { nota: NotaEvolucionAdministrativa }) {
  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/40">
        <span className="font-medium text-ink/70">{formatFechaHora(nota.creadoEn)}</span>
        <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-ink/50">
          Nota administrativa
        </span>
      </div>
      <p className="mt-2 text-sm font-medium text-ink">{motivoNotaAdministrativaLabel[nota.motivo]}</p>
      {nota.razon && <p className="mt-0.5 text-xs text-ink/60">Motivo: {razonNoAsistenciaLabel[nota.razon]}</p>}
      {nota.notaLibre && <p className="mt-1 text-sm text-ink/70">{nota.notaLibre}</p>}
      {nota.psoap && (
        <div className="mt-3 space-y-2 border-t border-edge/10 pt-2">
          {psoapCampos
            .filter((campo) => nota.psoap![campo.key]?.trim())
            .map((campo) => (
              <div key={campo.key} className="flex gap-2 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-[11px] font-bold text-accent">
                  {campo.letra}
                </span>
                <p className="text-ink/80">
                  <span className="font-medium text-ink/50">{campo.label}: </span>
                  {nota.psoap![campo.key]}
                </p>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function TarjetaV1({ nota }: { nota: NotaEvolucion }) {
  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-4">
      <div className="flex items-center justify-between text-xs text-ink/40">
        <span>
          <span className="font-medium text-ink/60">{nota.fecha}</span> · {nota.medico}
        </span>
      </div>
      <div className="mt-3 space-y-2">
        {psoapCampos
          .filter((campo) => nota[campo.key]?.trim())
          .map((campo) => (
            <div key={campo.key} className="flex gap-2 text-sm">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-[11px] font-bold text-accent">
                {campo.letra}
              </span>
              <p className="text-ink/80">
                <span className="font-medium text-ink/50">{campo.label}: </span>
                {nota[campo.key]}
              </p>
            </div>
          ))}
      </div>
    </div>
  );
}

export default function HistorialNotas({ patientId, onContinuarBorrador }: { patientId: string; onContinuarBorrador: (notaId: string) => void }) {
  const { notasEvolucionPorPaciente, diagnosticosPorPaciente } = usePatientData();
  const notas = notasEvolucionPorPaciente[patientId] ?? [];
  const diagnosticosCatalogo = diagnosticosPorPaciente[patientId] ?? [];

  const borradores = notas.filter((n): n is NotaEvolucionV2 => esNotaV2(n) && (n.estado === "borrador" || n.estado === "lista_revision"));
  const firmadasV2 = notas.filter(
    (n): n is NotaEvolucionV2 => esNotaV2(n) && (n.estado === "firmada" || n.estado === "con_aclaracion")
  );
  const administrativas = notas.filter(esNotaAdministrativa);
  const notasV1 = notas.filter((n): n is NotaEvolucion => !esNotaV2(n as NotaEvolucionAny) && !esNotaAdministrativa(n));

  // Firmadas v2 + administrativas en una sola línea de tiempo (por fecha
  // descendente) — una nota administrativa es un renglón de bitácora más,
  // no una categoría aparte de segunda clase.
  type EntradaHistorial =
    | { tipo: "v2"; fecha: string; nota: NotaEvolucionV2 }
    | { tipo: "administrativa"; fecha: string; nota: NotaEvolucionAdministrativa };
  const historial: EntradaHistorial[] = [
    ...firmadasV2.map((nota): EntradaHistorial => ({ tipo: "v2", fecha: nota.actualizadoEn ?? nota.creadoEn ?? "", nota })),
    ...administrativas.map((nota): EntradaHistorial => ({ tipo: "administrativa", fecha: nota.creadoEn ?? "", nota })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));

  if (notas.length === 0) {
    return <p className="rounded-2xl border border-dashed border-edge/15 bg-surface p-10 text-center text-sm text-ink/40">No hay notas de evolución registradas</p>;
  }

  return (
    <div className="space-y-6">
      {borradores.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink/50">Borradores</h3>
          <div className="space-y-2">
            {borradores.map((n) => (
              <TarjetaBorrador key={n.id} nota={n} onContinuar={() => onContinuarBorrador(n.id)} />
            ))}
          </div>
        </div>
      )}

      <div>
        {borradores.length > 0 && <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink/50">Historial</h3>}
        <div className="space-y-3">
          {historial.map((entrada) =>
            entrada.tipo === "v2" ? (
              <TarjetaFirmadaV2 key={entrada.nota.id} nota={entrada.nota} patientId={patientId} diagnosticosCatalogo={diagnosticosCatalogo} />
            ) : (
              <TarjetaAdministrativa key={entrada.nota.id} nota={entrada.nota} />
            )
          )}
          {notasV1.map((n) => (
            <TarjetaV1 key={n.id} nota={n} />
          ))}
        </div>
      </div>
    </div>
  );
}
