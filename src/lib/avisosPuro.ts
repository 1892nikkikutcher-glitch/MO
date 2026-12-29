/** Alertas al celular del equipo: qué cambio de una cita merece aviso, a quién le toca y qué dice.
 * Sin Firebase ni DOM para poder probarlo completo. */
import type { CitaAgenda, ClinicMember, Recurso } from "./patientData";
import { mismoNombre } from "./migracionIdentidadDoctor";

export type TipoAviso = "nueva" | "cancelada" | "espera";

export function esTipoAviso(valor: unknown): valor is TipoAviso {
  return valor === "nueva" || valor === "cancelada" || valor === "espera";
}

/** `hoy` en formato aaaa-mm-dd. Las citas de días pasados (capturas atrasadas, correcciones) no avisan. */
export function avisoPorCambioDeCita(antes: CitaAgenda | undefined, despues: CitaAgenda, hoy: string): TipoAviso | null {
  if (despues.fecha < hoy) return null;
  if (!antes) return despues.estatus === "Cancelada" ? null : "nueva";
  if (antes.estatus === despues.estatus) return null;
  if (despues.estatus === "Cancelada") return "cancelada";
  if (despues.estatus === "En espera" && despues.fecha === hoy) return "espera";
  return null;
}

export type MiembroParaAviso = Pick<ClinicMember, "uid" | "nombre" | "role" | "status" | "recursosVisibles">;
type CitaParaAviso = Pick<CitaAgenda, "medicoId" | "unidadId" | "recursoId">;

/** La cuenta del médico de la cita: quien se unió como colaborador tiene un recurso `ruid_{uid}`; los médicos dados de
 * alta a mano se emparejan por nombre. `null` si no se puede saber. */
export function uidDelMedico(cita: CitaParaAviso, recursos: Pick<Recurso, "id" | "nombre" | "tipo">[], miembros: MiembroParaAviso[]): string | null {
  const id = cita.medicoId || cita.recursoId;
  const recurso = recursos.find((r) => r.id === id && r.tipo === "medico");
  if (!recurso) return null;
  if (recurso.id.startsWith("ruid_")) return recurso.id.slice("ruid_".length);
  return miembros.find((m) => mismoNombre(m.nombre, recurso.nombre))?.uid ?? null;
}

/** Cita nueva o cancelada: su médico y recepción. En espera: solo su médico. Si no se sabe quién es el médico, les
 * llega a los administradores. Nadie recibe citas de calendarios que no puede ver, ni el especialista externo. */
export function destinatariosDeAviso(
  tipo: TipoAviso,
  cita: CitaParaAviso,
  recursos: Pick<Recurso, "id" | "nombre" | "tipo">[],
  miembros: MiembroParaAviso[]
): Set<string> {
  const equipo = miembros.filter((m) => m.status === "active" && m.role !== "especialista");
  const medico = uidDelMedico(cita, recursos, equipo);
  const hayMedico = equipo.some((m) => m.uid === medico);
  const ids = [cita.medicoId, cita.unidadId, cita.recursoId].filter(Boolean) as string[];
  const puedeVerla = (m: MiembroParaAviso) => !m.recursosVisibles?.length || ids.some((id) => m.recursosVisibles!.includes(id));
  return new Set(
    equipo
      .filter((m) => m.uid === medico || (!hayMedico && m.role === "admin") || (tipo !== "espera" && m.role === "colaborador"))
      .filter(puedeVerla)
      .map((m) => m.uid)
  );
}

const TITULOS: Record<TipoAviso, string> = { nueva: "Cita nueva", cancelada: "Cita cancelada", espera: "Paciente en espera" };

/** Solo iniciales: el aviso se ve con la pantalla bloqueada. */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => `${p[0].toUpperCase()}.`)
    .join(" ");
}

export function textoDeAviso(tipo: TipoAviso, cita: Pick<CitaAgenda, "fecha" | "horaInicio" | "paciente">): { titulo: string; cuerpo: string } {
  const [a, m, d] = cita.fecha.split("-").map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d)).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return { titulo: TITULOS[tipo], cuerpo: [dia, cita.horaInicio, iniciales(cita.paciente)].filter(Boolean).join(" · ") };
}
