/** "Por reagendar": pacientes cuya cita no se llegó a atender (No asistió, Cancelada o Reagendada) y que todavía
 * no tienen otra cita por venir ni la atendieron después. Es la lista para volver a llamarlos y darles lugar.
 * Pura (sin Firestore ni pantalla). */

type PacienteMin = { id: string; name: string; phone?: string; fusionadoEnId?: string };
type CitaMin = {
  id: string;
  patientId: string | null;
  fecha: string;
  horaInicio: string;
  estatus: string;
  tratamientos?: string[];
  razonNoAsistencia?: string;
  detalleNoAsistencia?: string;
};

/** Estatus de una cita que no se atendió y que el consultorio querría recuperar. */
export const ESTATUS_SIN_ATENDER = ["No Asistió", "Cancelada", "Reagendada"] as const;
/** Estatus de una cita que todavía está por ocurrir (cuenta como "ya tiene próxima cita"). */
const ESTATUS_PENDIENTES = ["Agendada", "Confirmada", "En espera"];

/** Cuántos días hacia atrás se busca una cita sin atender; más viejas ya no se ofrecen para no llenar la lista. */
export const DIAS_PARA_REAGENDAR = 90;

export type PacientePorReagendar<P extends PacienteMin = PacienteMin, C extends CitaMin = CitaMin> = {
  paciente: P;
  /** La cita sin atender más reciente de ese paciente. */
  cita: C;
  /** Días desde esa cita (0 = hoy; negativo si es de una fecha futura que se canceló). */
  diasDesde: number;
};

const aIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function diasEntre(fechaIso: string, hoy: Date): number {
  const [y, m, d] = fechaIso.split("-").map(Number);
  const desde = Date.UTC(y, m - 1, d);
  const hasta = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((hasta - desde) / 86_400_000);
}

export function pacientesPorReagendar<P extends PacienteMin, C extends CitaMin>(
  pacientes: P[],
  citas: C[],
  hoy: Date = new Date(),
  opciones: { dias?: number; limite?: number } = {}
): PacientePorReagendar<P, C>[] {
  const dias = opciones.dias ?? DIAS_PARA_REAGENDAR;
  const hoyIso = aIso(hoy);
  const desdeIso = aIso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias));

  const porPaciente = new Map<string, C[]>();
  for (const c of citas) {
    if (!c.patientId) continue;
    const lista = porPaciente.get(c.patientId) ?? [];
    lista.push(c);
    porPaciente.set(c.patientId, lista);
  }

  const resultado: PacientePorReagendar<P, C>[] = [];
  for (const paciente of pacientes) {
    if (paciente.fusionadoEnId) continue;
    const suyas = porPaciente.get(paciente.id) ?? [];
    if (suyas.some((c) => ESTATUS_PENDIENTES.includes(c.estatus) && c.fecha >= hoyIso)) continue; // ya tiene próxima cita

    const sinAtender = suyas
      .filter((c) => (ESTATUS_SIN_ATENDER as readonly string[]).includes(c.estatus) && c.fecha >= desdeIso)
      .sort((a, b) => `${b.fecha} ${b.horaInicio}`.localeCompare(`${a.fecha} ${a.horaInicio}`));
    const ultima = sinAtender[0];
    if (!ultima) continue;
    // Si después de esa cita sí vino (o se le atendió ese mismo día), ya no hay nada que recuperar.
    if (suyas.some((c) => c.estatus === "Atendida" && c.fecha >= ultima.fecha)) continue;

    resultado.push({ paciente, cita: ultima, diasDesde: diasEntre(ultima.fecha, hoy) });
  }
  // La más reciente primero: es a quien todavía se le puede dar seguimiento mientras lo recuerda.
  return resultado
    .sort((a, b) => `${b.cita.fecha} ${b.cita.horaInicio}`.localeCompare(`${a.cita.fecha} ${a.cita.horaInicio}`))
    .slice(0, opciones.limite ?? 50);
}

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Mensaje de WhatsApp para ofrecerle una nueva cita a quien no pudo ser atendido. */
export function mensajeReagendarCita(args: {
  nombrePaciente: string;
  clinica?: string;
  estatus: string;
  fecha: string;
  tratamiento?: string;
}): string {
  const primerNombre = args.nombrePaciente.trim().split(/\s+/)[0] || "";
  const saludo = `Hola${primerNombre ? ` ${primerNombre}` : ""}, te escribimos de ${args.clinica?.trim() || "tu consultorio dental"}.`;
  const [y, m, d] = args.fecha.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  const cuando = Number.isNaN(fecha.getTime()) ? "" : ` del ${DIAS_LARGOS[fecha.getDay()]} ${d} de ${MESES_LARGOS[m - 1]}`;
  const de = args.tratamiento?.trim() ? ` de ${args.tratamiento.trim()}` : "";
  const queSucedio = args.estatus === "No Asistió" ? "no pudimos verte en" : "quedó pendiente";
  return `${saludo} Tu cita${de}${cuando} ${queSucedio}. ¿Te gustaría reagendarla? Dime qué día y horario te acomoda y lo acomodamos.`;
}
