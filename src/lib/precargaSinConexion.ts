import { collection, doc, getDoc, getDocs, type Firestore } from "firebase/firestore";
import { rutaDatosClinica } from "@/lib/clinicaId";

/** Precarga de expedientes para trabajar sin conexión (Fase 2). Firestore solo guarda en el dispositivo lo que alguna
 * vez se leyó: el listado de pacientes y la agenda ya están siempre (tienen listeners fijos), pero el detalle de cada
 * paciente — presupuestos, pagos, plan de tratamiento, notas… — solo si alguien abrió ese expediente CON conexión.
 * Aquí se leen, una sola vez y sin dejar listeners abiertos, los expedientes de quienes tienen cita hoy y los próximos
 * días, para que recepción pueda cobrar y consultar aunque se vaya el internet. Solo corre en dispositivos con el modo
 * sin conexión encendido y con conexión. */

/** Subcolecciones del paciente que `cargarDatosPaciente` (PatientDataContext) abre al entrar a un expediente. */
export const SUBCOLECCIONES_PACIENTE = [
  "presupuestos",
  "pagos",
  "recetas",
  "diagnosticos",
  "planTratamiento",
  "devoluciones",
  "comparativas",
  "laboratorios",
  "membresias",
  "notasEvolucion",
] as const;

/** Documentos únicos del paciente: [subcolección, id]. */
export const DOCUMENTOS_PACIENTE: ReadonlyArray<readonly [string, string]> = [
  ["historiaClinica", "respuestas"],
  ["fotos", "datos"],
];

export const DIAS_A_PRECARGAR = 3;
export const MAXIMO_PACIENTES = 60;
export const ESPERA_ENTRE_PRECARGAS_MS = 30 * 60 * 1000;
const ESTATUS_SIN_ATENCION = new Set(["Cancelada", "Reagendada", "No Asistió"]);

export interface CitaParaPrecarga {
  patientId: string | null;
  fecha: string; // AAAA-MM-DD
  horaInicio: string;
  estatus: string;
}

/** `fecha` (AAAA-MM-DD) más `dias`, también AAAA-MM-DD (calendario local, sin husos horarios de por medio). */
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const f = new Date(a, m - 1, d + dias);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
}

/** Pacientes con cita desde `hoy` y los `dias` siguientes (contando hoy), en orden de atención, sin repetir y sin citas
 * canceladas, reagendadas o de inasistencia. Las de hoy van primero. */
export function pacientesAPrecargar(
  citas: CitaParaPrecarga[],
  hoy: string,
  dias = DIAS_A_PRECARGAR,
  maximo = MAXIMO_PACIENTES
): string[] {
  const ultimo = sumarDias(hoy, dias - 1);
  const dentro = citas
    .filter((c) => c.patientId && c.fecha >= hoy && c.fecha <= ultimo && !ESTATUS_SIN_ATENCION.has(c.estatus))
    .sort((a, b) => (a.fecha + a.horaInicio).localeCompare(b.fecha + b.horaInicio));
  const vistos = new Set<string>();
  for (const c of dentro) {
    if (vistos.size >= maximo) break;
    vistos.add(c.patientId as string);
  }
  return [...vistos];
}

/** ¿Toca volver a precargar? `ultima` es la marca (ms) de la última corrida en este dispositivo. */
export function tocaPrecargar(ultima: number | null, ahora: number, espera = ESPERA_ENTRE_PRECARGAS_MS): boolean {
  return ultima == null || ahora - ultima >= espera || ahora < ultima;
}

export interface OpcionesPrecarga {
  db: Firestore;
  clinicUid: string;
  ids: string[];
  /** Cuántos pacientes se leen a la vez (poca, para no competir con lo que la persona está haciendo). */
  concurrencia?: number;
  /** Devuelve false para parar (se perdió la conexión, se cerró sesión, se cambió de clínica…). */
  seguir: () => boolean;
}

export interface ResultadoPrecarga {
  pacientes: number;
  lecturasFallidas: number;
}

/** Lee del servidor, y por lo tanto deja en la caché del dispositivo, el expediente de cada paciente. Un permiso
 * denegado o un fallo suelto en una subcolección no detiene el resto: solo se cuenta. */
export async function precargarExpedientes(op: OpcionesPrecarga): Promise<ResultadoPrecarga> {
  const base = rutaDatosClinica(op.clinicUid);
  const pendientes = [...op.ids];
  let pacientes = 0;
  let lecturasFallidas = 0;

  async function leerPaciente(id: string) {
    const raiz = `${base}/pacientes/${id}`;
    const tareas: Promise<unknown>[] = [
      ...SUBCOLECCIONES_PACIENTE.map((sub) => getDocs(collection(op.db, `${raiz}/${sub}`))),
      ...DOCUMENTOS_PACIENTE.map(([sub, docId]) => getDoc(doc(op.db, `${raiz}/${sub}`, docId))),
    ];
    const resultados = await Promise.allSettled(tareas);
    lecturasFallidas += resultados.filter((r) => r.status === "rejected").length;
    pacientes += 1;
  }

  async function trabajador() {
    while (op.seguir()) {
      const id = pendientes.shift();
      if (!id) return;
      await leerPaciente(id);
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, op.concurrencia ?? 2) }, trabajador));
  return { pacientes, lecturasFallidas };
}
