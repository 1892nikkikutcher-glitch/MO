/** Marcar la cita como "Atendida" cuando ya hay constancia de que el paciente fue atendido: se registró un pago o se abrió
 * una nota de evolución. Así nadie tiene que acordarse de cambiar el estatus a mano para que la cita cuente.
 *
 * Solo se pasan a "Atendida" las citas que siguen vigentes (Agendada, Confirmada, En espera). Una cita Cancelada,
 * Reagendada o de No Asistió se respeta tal cual, aunque ese día se haya cobrado algo: ahí el estatus lo decidió una
 * persona. Una cita futura tampoco se toca.
 *
 * Lógica pura, sin React ni Firestore. */

import { aplicarEstatusConMotivo } from "./noAsistencia";
import type { CitaAgenda } from "./patientData";

const SE_PUEDEN_ATENDER = new Set<string>(["Agendada", "Confirmada", "En espera"]);

/** Qué cita se da por atendida: la que la nota señala (`citaId`) o, si no, la del paciente en esa fecha. Con varias citas
 * el mismo día, la más temprana que siga vigente. Nunca una cita de un día posterior a hoy. */
export function citaQueSeAtiende(
  citas: CitaAgenda[],
  datos: { patientId: string; fechaISO: string; citaId?: string | null },
  hoyISO: string
): CitaAgenda | null {
  if (datos.citaId) {
    const c = citas.find((x) => x.id === datos.citaId);
    return c && c.patientId === datos.patientId && SE_PUEDEN_ATENDER.has(c.estatus) && c.fecha <= hoyISO ? c : null;
  }
  if (datos.fechaISO > hoyISO) return null;
  const candidatas = citas
    .filter((c) => c.patientId === datos.patientId && c.fecha === datos.fechaISO && SE_PUEDEN_ATENDER.has(c.estatus))
    .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
  return candidatas[0] ?? null;
}

/** La lista de citas con esa cita ya en "Atendida". Si no hay cita que marcar, devuelve la misma lista (misma referencia),
 * para que quien guarda pueda saltarse la escritura. */
export function marcarCitaAtendidaPorActividad(
  citas: CitaAgenda[],
  datos: { patientId: string; fechaISO: string; citaId?: string | null },
  hoyISO: string
): CitaAgenda[] {
  const objetivo = citaQueSeAtiende(citas, datos, hoyISO);
  if (!objetivo) return citas;
  return citas.map((c) => (c.id === objetivo.id ? aplicarEstatusConMotivo(c, "Atendida") : c));
}
