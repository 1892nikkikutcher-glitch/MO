/** Última limpieza o tratamiento preventivo de UN paciente, y el mensaje para recordarle que conviene repetirlo cada seis
 * meses. Pura (sin Firestore ni pantalla): recibe las citas y las notas de evolución del paciente. */

import type { CitaAgenda } from "./patientData";
import type { NotaEvolucionAny } from "./notasEvolucion";
import { esNotaV2 } from "./notasEvolucion";
import { mesesEntre, textoHace, type NivelAusencia } from "./ultimaConsulta";

/** Cada cuántos meses conviene la limpieza (el mismo corte que la sugerencia de prevención del resto de la app). */
export const MESES_ENTRE_LIMPIEZAS = 6;

/** ¿El nombre de un procedimiento o tratamiento es preventivo? Limpieza, profilaxis, flúor, selladores y similares. */
export function esTratamientoPreventivo(texto: string | undefined | null): boolean {
  if (!texto) return false;
  return /limpieza|profilaxis|fl[uú]or|sellador|detartraje|control de placa|higiene dental|prevenci[oó]n|preventiv/i.test(texto);
}

export type UltimaPrevencion = {
  /** Fecha ISO (YYYY-MM-DD) de la última limpieza o tratamiento preventivo registrado. */
  fecha: string;
  /** De dónde sale: una nota de evolución con el procedimiento hecho, o una cita marcada Atendida. */
  origen: "nota" | "cita";
  /** Qué fue (el nombre del procedimiento o del tratamiento), para el mensaje y la ayuda. */
  nombre: string;
  meses: number;
  dias: number;
  /** "reciente" (menos de 6 meses), "revisar" (6 a 11) o "urgente" (un año o más). */
  nivel: NivelAusencia;
};

const aIsoLocal = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function diasEntre(desdeISO: string, hastaISO: string): number {
  const ms = new Date(`${hastaISO}T00:00:00`).getTime() - new Date(`${desdeISO}T00:00:00`).getTime();
  return Math.max(0, Math.round(ms / 86400000));
}

/**
 * Busca el registro preventivo más reciente hasta hoy:
 *  - una nota de evolución (que ya no sea borrador) cuyo procedimiento realizado sea una limpieza o algo preventivo;
 *    su fecha es la de la cita a la que pertenece, y si no tiene cita, la del día en que se creó la nota;
 *  - una cita marcada "Atendida" cuyos tratamientos agendados incluyan algo preventivo.
 * Sin ninguna, devuelve null.
 */
export function ultimaPrevencionDe(args: {
  citas: Pick<CitaAgenda, "id" | "fecha" | "estatus" | "tratamientos">[];
  notas: NotaEvolucionAny[];
  hoyISO: string;
}): UltimaPrevencion | null {
  const { citas, notas, hoyISO } = args;
  const candidatos: { fecha: string; origen: "nota" | "cita"; nombre: string }[] = [];

  for (const n of notas) {
    if (!esNotaV2(n) || n.estado === "borrador") continue;
    const detalle = n.detalleProcedimiento;
    if (!detalle) continue;
    if (detalle.tipo !== "limpieza" && !esTratamientoPreventivo(detalle.procedimientoNombre)) continue;
    const cita = n.encabezado.citaId ? citas.find((c) => c.id === n.encabezado.citaId) : undefined;
    const fecha = cita?.fecha ?? aIsoLocal(n.creadoEn);
    candidatos.push({ fecha, origen: "nota", nombre: detalle.procedimientoNombre || "Limpieza dental" });
  }

  for (const c of citas) {
    if (c.estatus !== "Atendida") continue;
    const preventivo = (c.tratamientos ?? []).find((t) => esTratamientoPreventivo(t));
    if (preventivo) candidatos.push({ fecha: c.fecha, origen: "cita", nombre: preventivo });
  }

  const pasados = candidatos.filter((c) => c.fecha <= hoyISO).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const mejor = pasados[0];
  if (!mejor) return null;
  const meses = mesesEntre(mejor.fecha, hoyISO);
  return {
    ...mejor,
    meses,
    dias: diasEntre(mejor.fecha, hoyISO),
    nivel: meses < MESES_ENTRE_LIMPIEZAS ? "reciente" : meses < 12 ? "revisar" : "urgente",
  };
}

/** Mensaje de WhatsApp que recuerda la importancia de la limpieza semestral. Se abre ya escrito: quien lo manda lo revisa
 * y lo envía. */
export function mensajeRecordatorioSemestral(args: {
  nombrePaciente: string;
  clinica?: string;
  ultima: Pick<UltimaPrevencion, "meses" | "dias"> | null;
}): string {
  const primerNombre = args.nombrePaciente.trim().split(/\s+/)[0] || "";
  const saludo = `Hola${primerNombre ? ` ${primerNombre}` : ""}, te escribimos de ${args.clinica?.trim() || "tu consultorio dental"}.`;
  const importancia =
    "Cada seis meses conviene una limpieza dental: así se previenen caries, sarro y problemas de encías antes de que duelan o cuesten más.";
  const ultima = args.ultima
    ? `Tu última visita preventiva fue ${textoHace(args.ultima)}.`
    : "Aún no tenemos una visita preventiva tuya en el expediente.";
  return `${saludo} ${importancia} ${ultima} ¿Quieres que te apartemos un lugar? Dime qué día y horario te conviene.`;
}
