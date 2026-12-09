/** Primeros pasos en MO: tres tareas principales que llevan a quien entra por primera vez hasta su primera cita
 * (consultorio → primer paciente → primera cita) y, después, acciones opcionales para completar la puesta en marcha.
 * Lógica pura: qué tareas hay, cuáles ya están hechas según los DATOS GUARDADOS de la clínica activa (no según haber
 * pasado de pantalla), qué opcionales le tocan a cada rol y cómo se recuerda el avance. */

import type { RolClinica } from "./patientData";
import { moduloVisibleParaRol } from "./permisosRol";

/** Lo que se sabe de la clínica activa para marcar una tarea como hecha. */
export type DatosTutorial = {
  consultorioCapturado: boolean;
  hayPacientes: boolean;
  hayCitas: boolean;
  hayPresupuestos: boolean;
  hayPagos: boolean;
  /** Hay otro administrador activo además de quien usa la guía. */
  hayOtroAdmin: boolean;
};

export type IdTarea = "consultorio" | "paciente" | "cita";

export type TareaPrincipal = {
  id: IdTarea;
  titulo: string;
  /** Una frase: qué se hace y para qué sirve. */
  descripcion: string;
  /** Texto del botón que abre el formulario de la tarea. */
  etiqueta: string;
  /** Hecha = los datos ya están guardados. Avanzar o cerrar una pantalla nunca la completa. */
  hecha: (datos: DatosTutorial) => boolean;
};

export const TAREAS_PRINCIPALES: readonly TareaPrincipal[] = [
  {
    id: "consultorio",
    titulo: "Configura tu consultorio",
    descripcion: "Nombre, teléfono, horario y quién atiende. Salen en la agenda, los recibos y los mensajes a tus pacientes.",
    etiqueta: "Configurar mi consultorio",
    hecha: (d) => d.consultorioCapturado,
  },
  {
    id: "paciente",
    titulo: "Registra a tu primer paciente",
    descripcion: "Con su nombre y celular basta por ahora; el expediente completo se llena después.",
    etiqueta: "Registrar paciente",
    hecha: (d) => d.hayPacientes,
  },
  {
    id: "cita",
    titulo: "Agenda su primera cita",
    descripcion: "Se abre la agenda con tu paciente ya elegido; solo confirmas el día y la hora.",
    etiqueta: "Agendar la cita",
    hecha: (d) => d.hayCitas,
  },
];

/** Las tareas que le tocan a un rol. Configurar el consultorio es del administrador (las reglas no dejan a nadie más
 * escribir esos datos): para los demás roles quedan dos. */
export function tareasParaRol(rol: RolClinica | null | undefined): TareaPrincipal[] {
  return TAREAS_PRINCIPALES.filter((t) => t.id !== "consultorio" || !rol || rol === "admin");
}

/** Cuántas de las tareas principales están hechas según los datos guardados. */
export function tareasCompletadas(datos: DatosTutorial, tareas: readonly TareaPrincipal[] = TAREAS_PRINCIPALES): number {
  return tareas.filter((t) => t.hecha(datos)).length;
}

/** «1 de 3 tareas completadas». Es el único contador de la guía. */
export function textoContador(hechas: number, total: number = TAREAS_PRINCIPALES.length): string {
  return `${hechas} de ${total} ${total === 1 ? "tarea completada" : "tareas completadas"}`;
}

/** La primera tarea principal que falta, o null si ya están todas. */
export function proximaTarea(datos: DatosTutorial, tareas: readonly TareaPrincipal[] = TAREAS_PRINCIPALES): TareaPrincipal | null {
  return tareas.find((t) => !t.hecha(datos)) ?? null;
}

// ---------- Acciones opcionales (después de la primera cita) ----------

/** A dónde lleva el botón de una acción opcional. */
export type DestinoTutorial =
  | { tipo: "pagina"; pagina: string }
  | { tipo: "guia-primer-paciente" }
  | { tipo: "registrar-pago" };

export type AccionOpcional = {
  id: string;
  titulo: string;
  descripcion: string;
  etiqueta: string;
  destino: DestinoTutorial;
  /** Id del módulo del menú: si el rol no lo ve, la acción no se muestra. */
  modulo?: string;
  /** Solo para el administrador (finanzas y equipo). */
  soloAdmin?: boolean;
  /** Si los datos de la clínica ya la cubren (se muestra una palomita). Sin esto no se puede comprobar. */
  hecha?: (datos: DatosTutorial) => boolean;
};

export const ACCIONES_OPCIONALES: readonly AccionOpcional[] = [
  {
    id: "recetas",
    titulo: "Configura tus recetas",
    descripcion: "Tu cédula, especialidad y firma salen en cada receta y consentimiento.",
    etiqueta: "Abrir Médicos y Recetas",
    destino: { tipo: "pagina", pagina: "administracion-perfil" },
    modulo: "administracion",
  },
  {
    id: "medicos",
    titulo: "Agrega más médicos",
    descripcion: "Cada médico o sillón tiene su calendario y su color en la agenda.",
    etiqueta: "Abrir la Agenda",
    destino: { tipo: "pagina", pagina: "agenda" },
  },
  {
    id: "equipo",
    titulo: "Invita a tu equipo",
    descripcion: "Tus asistentes y otros doctores entran con su cuenta y ven solo lo que tú decidas.",
    etiqueta: "Abrir Colaboradores",
    destino: { tipo: "pagina", pagina: "administracion-colaboradores" },
    soloAdmin: true,
  },
  {
    id: "segundo-admin",
    titulo: "Nombra un segundo administrador",
    descripcion: "Si un día pierdes tu correo o tu celular, otra persona de confianza podrá administrar la clínica y darte acceso de nuevo.",
    etiqueta: "Invitar administrador",
    destino: { tipo: "pagina", pagina: "administracion-colaboradores" },
    soloAdmin: true,
    hecha: (d) => d.hayOtroAdmin,
  },
  {
    id: "expediente",
    titulo: "Completa su expediente",
    descripcion: "Te acompaño pestaña por pestaña: historia clínica, fotografías y notas.",
    etiqueta: "Empezar con el expediente",
    destino: { tipo: "guia-primer-paciente" },
  },
  {
    id: "presupuesto",
    titulo: "Prepara un presupuesto",
    descripcion: "Arma el plan de tratamiento con sus precios desde el expediente del paciente.",
    etiqueta: "Abrir Pacientes",
    destino: { tipo: "pagina", pagina: "pacientes" },
    hecha: (d) => d.hayPresupuestos,
  },
  {
    id: "pago",
    titulo: "Registra un pago",
    descripcion: "Cada pago baja el saldo del presupuesto y alimenta tus finanzas.",
    etiqueta: "Registrar pago",
    destino: { tipo: "registrar-pago" },
    soloAdmin: true,
    hecha: (d) => d.hayPagos,
  },
];

/** Las opcionales que le corresponden a un rol: sin lo financiero ni el equipo si no es administrador, y sin lo que su
 * menú no muestra. */
export function accionesOpcionalesParaRol(rol: RolClinica | null | undefined): AccionOpcional[] {
  return ACCIONES_OPCIONALES.filter((a) => {
    if (a.soloAdmin && rol !== "admin") return false;
    if (a.modulo && !moduloVisibleParaRol(rol, a.modulo)) return false;
    return true;
  });
}

// ---------- Avance recordado ----------

export type EstadoTutorial = {
  /** Ya lo terminó u omitió: no vuelve a salir solo. */
  visto: boolean;
  /** Paciente que se registró desde la guía: la cita se abre con él ya elegido. */
  pacienteId?: string;
  /** Médico elegido o dado de alta desde la guía: la cita lo conserva. */
  medicoId?: string;
};

export const claveTutorial = (uid: string) => `tutorialInicio:${uid}`;

/** Lee lo guardado sin reventar con datos viejos, vacíos o dañados (el formato anterior guardaba `paso`; se ignora). */
export function leerEstadoTutorial(crudo: string | null): EstadoTutorial {
  if (!crudo) return { visto: false };
  try {
    const x = JSON.parse(crudo) as Partial<EstadoTutorial> | null;
    const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
    const estado: EstadoTutorial = { visto: x?.visto === true };
    const pacienteId = texto(x?.pacienteId);
    const medicoId = texto(x?.medicoId);
    if (pacienteId) estado.pacienteId = pacienteId;
    if (medicoId) estado.medicoId = medicoId;
    return estado;
  } catch {
    return { visto: false };
  }
}

/** Qué paciente y qué médico llevar a la cita. Lo guardado por la guía solo vale si todavía existe; sin él, se usa el
 * médico responsable del paciente y, si no hay, el único médico de la clínica. Nunca se inventa uno. */
export function seleccionParaCita(
  estado: EstadoTutorial,
  pacientes: { id: string; medicoResponsableId?: string }[],
  medicos: { id: string }[],
): { pacienteId: string | null; recursoId: string | null } {
  const paciente = estado.pacienteId ? pacientes.find((p) => p.id === estado.pacienteId) : undefined;
  const existe = (id: string | undefined) => !!id && medicos.some((m) => m.id === id);
  const recursoId =
    (existe(estado.medicoId) ? estado.medicoId : undefined) ??
    (existe(paciente?.medicoResponsableId) ? paciente?.medicoResponsableId : undefined) ??
    (medicos.length === 1 ? medicos[0].id : undefined) ??
    null;
  return { pacienteId: paciente?.id ?? null, recursoId };
}
