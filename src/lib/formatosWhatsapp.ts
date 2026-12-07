/** Plantillas de mensajes de WhatsApp, editables desde Administración >
 * Formatos WhatsApp. Usan marcadores {{clave}} que se sustituyen con los
 * datos reales de la cita antes de enviarse. */

import type { CitaAgenda } from "@/lib/patientData";
import { fechaPagoAIso } from "./metas";

export type FormatosWhatsApp = {
  confirmacionCita: string;
  encuestaSatisfaccion: string;
  reciboPago: string;
  /** Formatos que la clínica agrega por su cuenta (indicaciones, recordatorio de limpieza, cobranza amable…). Se
   * envían desde el expediente del paciente. Ausente = todavía no agregó ninguno. */
  personalizados?: FormatoPersonalizado[];
};

/** Un formato de WhatsApp propio de la clínica: nombre para reconocerlo y el texto con sus {{marcadores}}. */
export type FormatoPersonalizado = { id: string; nombre: string; texto: string };

/** Marcadores que se rellenan solos al enviar un formato propio desde el expediente. */
export const VARIABLES_FORMATO_PERSONALIZADO = [
  { clave: "clinica", ayuda: "nombre del consultorio" },
  { clave: "paciente", ayuda: "nombre del paciente" },
  { clave: "medico", ayuda: "su médico responsable" },
  { clave: "fecha", ayuda: "la fecha de hoy" },
] as const;

export const LIMITE_FORMATOS_PERSONALIZADOS = 30;

/** Un formato propio nuevo, con un texto de arranque para que no se vea vacío. */
export function formatoPersonalizadoNuevo(): FormatoPersonalizado {
  return {
    id: `fmt${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
    nombre: "Formato nuevo",
    texto: "Hola {{paciente}}, te escribimos de {{clinica}}.\n\n",
  };
}

/** Lo que se guarda: sin formatos sin texto ni nombre repetido de más, y con el nombre recortado. Nunca devuelve algo
 * que Firestore no acepte (sin `undefined`). */
export function limpiarFormatosPersonalizados(lista: FormatoPersonalizado[] | undefined): FormatoPersonalizado[] {
  return (lista ?? [])
    .map((f) => ({ id: f.id, nombre: (f.nombre ?? "").trim().slice(0, 60), texto: f.texto ?? "" }))
    .filter((f) => f.id && f.texto.trim() !== "")
    .map((f) => ({ ...f, nombre: f.nombre || "Formato sin nombre" }))
    .slice(0, LIMITE_FORMATOS_PERSONALIZADOS);
}

/** Cambia un formato de la lista por id sin tocar los demás. */
export function conFormatoActualizado(lista: FormatoPersonalizado[] | undefined, formato: FormatoPersonalizado): FormatoPersonalizado[] {
  const actual = lista ?? [];
  return actual.some((f) => f.id === formato.id) ? actual.map((f) => (f.id === formato.id ? formato : f)) : [...actual, formato];
}

/** Marcadores {{...}} que el texto usa y que MO no sabe rellenar (para avisar de una errata como {{pacient}} o de
 * espacios de más como {{ paciente }}, que tampoco se rellenan). Se devuelven tal como están escritos. */
export function marcadoresDesconocidos(texto: string, conocidos: readonly string[]): string[] {
  const usados = Array.from(texto.matchAll(/\{\{([^{}]*)\}\}/g), (m) => m[1]);
  return Array.from(new Set(usados.filter((u) => !conocidos.includes(u))));
}

export const formatosWhatsAppInicial: FormatosWhatsApp = {
  confirmacionCita: `¡Hola, qué tal! Escribimos de *{{clinica}}* para confirmar la cita de *{{paciente}}* programada para el día *{{fecha}}* a las *{{hora}}* para *{{procedimiento}}*.

Costo estimado: *{{costo}}*

Le pedimos confirmar su asistencia respondiendo este mensaje. En caso de no confirmar, la cita podría ser cancelada sin previo aviso.

Por favor responda con una de estas opciones:
🟢 *Confirmo cita*
🟡 *Reagendar*
🔴 *Cancelar*

Si necesita reagendar o cancelar, agradecemos su aviso oportuno antes de las 04:00 pm del día anterior, para poder ofrecer el espacio a otro paciente y administrar mejor nuestros tiempos.

*Tolerancia máxima de 10 min. Anticipe sus tiempos para trámites en administración.*

¡Agradecemos su cooperación para atenderle como se merece, que tenga un lindo día!

*Horario de recepción:*
*Lun - vie 10:00 h a 18:00 h*
*Sáb 15:00 h a 18:00 h*`,
  encuestaSatisfaccion: `¡Hola *{{paciente}}*! Somos de *{{clinica}}*.

Gracias por confiarnos su *{{procedimiento}}*. Nos encantaría conocer su experiencia:

¿Qué calificación le daría a su atención, del 1 al 5? Y si gusta, cuéntenos qué podemos mejorar.

¡Gracias por su tiempo!`,
  reciboPago: `*Recibo de Pago*
*{{clinica}}*

Paciente: {{paciente}}
Fecha: {{fecha}}
Médico: {{medico}}
Forma de pago: {{formaPago}}

{{conceptos}}

*Total: {{total}}*{{proximaCita}}{{saldoCashback}}

¡Gracias por su confianza!`,
};

/** Dónde y con quién es la cita, para el recordatorio: "📍 *Juan Corrales* — Calle… / Le atiende: *Dr. X*".
 * Vacío si no hay ni sede ni médico. */
export function ubicacionParaMensaje(datos: { sede?: string; direccion?: string; medico?: string }): string {
  const lineas: string[] = [];
  if (datos.sede) lineas.push(`📍 *${datos.sede}*${datos.direccion ? ` — ${datos.direccion}` : ""}`);
  if (datos.medico) lineas.push(`Le atiende: *${datos.medico}*`);
  return lineas.join("\n");
}

/** Plantilla lista para rellenar: si la que tiene guardada la clínica no usa {{sede}} ni {{ubicacion}} (las
 * anteriores a las sedes no los tienen) y hay una ubicación que decir, se agrega tras el primer párrafo. */
export function plantillaConUbicacion(plantilla: string, ubicacion: string): string {
  if (!ubicacion || plantilla.includes("{{ubicacion}}") || plantilla.includes("{{sede}}")) return plantilla;
  const corte = plantilla.indexOf("\n\n");
  if (corte === -1) return `${plantilla}\n\n{{ubicacion}}`;
  return `${plantilla.slice(0, corte)}\n\n{{ubicacion}}${plantilla.slice(corte)}`;
}

/** Plantilla de la confirmación lista para rellenar: si la que tiene guardada la clínica no usa {{costo}} (se personalizó
 * sin esa línea) y la cita sí tiene un costo capturado, se agrega "Costo estimado" tras el primer párrafo para que el
 * paciente lo vea. Sin costo capturado se deja como está. */
export function plantillaConCosto(plantilla: string, hayCosto: boolean): string {
  if (!hayCosto || plantilla.includes("{{costo}}")) return plantilla;
  const linea = "Costo estimado: *{{costo}}*";
  const corte = plantilla.indexOf("\n\n");
  if (corte === -1) return `${plantilla}\n\n${linea}`;
  return `${plantilla.slice(0, corte)}\n\n${linea}${plantilla.slice(corte)}`;
}

/** El costo capturado en la cita es texto libre; cuenta solo si trae algún número ("$1,200", "1200 aprox."). */
export function costoCapturado(costo: string | undefined): string {
  const texto = (costo ?? "").trim();
  return /\d/.test(texto) ? texto : "";
}

/** Plantilla del recibo lista para rellenar: si la que tiene guardada la clínica no usa {{saldoCashback}} (las anteriores
 * a esta variable no la tienen), el saldo se pone justo después de la próxima cita, o al final si tampoco la usa. */
export function plantillaConSaldoCashback(plantilla: string): string {
  if (plantilla.includes("{{saldoCashback}}")) return plantilla;
  if (plantilla.includes("{{proximaCita}}")) return plantilla.split("{{proximaCita}}").join("{{proximaCita}}{{saldoCashback}}");
  return `${plantilla.trimEnd()}{{saldoCashback}}`;
}

export function renderPlantilla(plantilla: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (texto, [clave, valor]) => texto.split(`{{${clave}}}`).join(valor),
    plantilla
  );
}

const MESES_LARGO = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export function formatFechaLarga(fechaISO: string): string {
  const d = new Date(`${fechaISO}T00:00:00`);
  if (Number.isNaN(d.getTime())) return fechaISO;
  return `${d.getDate()} de ${MESES_LARGO[d.getMonth()]} de ${d.getFullYear()}`;
}

export function formatHora12(hora24: string): string {
  const [hStr, mStr] = hora24.split(":");
  let h = Number(hStr);
  if (Number.isNaN(h)) return hora24;
  const m = (mStr ?? "00").padStart(2, "0");
  const sufijo = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${sufijo}`;
}

/** Suma meses a una fecha "YYYY-MM-DD" armándola por componentes en hora
 * local — `new Date("YYYY-MM-DD")` la interpreta como medianoche UTC, lo
 * que corre un día hacia atrás en timezones detrás de UTC (México). */
function sumarMeses(fechaISO: string, meses: number): string {
  const [y, m, d] = fechaISO.split("-").map(Number);
  const fecha = new Date(y, m - 1 + meses, d);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
}

/** La siguiente cita agendada del paciente después de hoy, sin contar canceladas ni reagendadas. */
export function siguienteCita(citas: CitaAgenda[], patientId: string): CitaAgenda | undefined {
  const hoy = new Date();
  const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return citas
    .filter((c) => c.patientId === patientId && c.estatus !== "Cancelada" && c.estatus !== "Reagendada" && c.fecha > hoyISO)
    .sort((a, b) => (a.fecha + a.horaInicio).localeCompare(b.fecha + b.horaInicio))[0];
}

/** Texto listo para insertar en {{proximaCita}} del recibo de pago: la
 * siguiente cita agendada de ESTE paciente, DESPUÉS de hoy (no cuenta la
 * cita de hoy mismo — normalmente es la que se está pagando ahora, no una
 * "próxima" cita; sin este corte, cobrar la cita de hoy anunciaba "su
 * próxima cita es hoy"), sin contar canceladas ni reagendadas — una
 * reagendada deja su fecha vieja intacta en su propio registro, así que
 * contarla mostraría la fecha equivocada. Si no tiene ninguna, en vez de
 * dejar la línea vacía sugiere una fecha tentativa de control a 6 meses de
 * la fecha del pago — es solo texto informativo, nunca agenda una cita
 * real. */
export function buildProximaCitaTexto(citas: CitaAgenda[], patientId: string, fechaPago: string): string {
  const hoy = new Date();
  const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  const proxima = siguienteCita(citas, patientId);

  if (proxima) {
    const costo = costoCapturado(proxima.costo);
    // "1200" suelto se lee mejor como "$1200"; si ya trae signo o texto, se respeta tal cual.
    const costoLegible = costo && /^[\d.,]+$/.test(costo) ? `$${costo}` : costo;
    return `\n\nSu próxima cita es el ${formatFechaLarga(proxima.fecha)} a las ${formatHora12(proxima.horaInicio)}.${
      costoLegible ? ` Costo estimado: ${costoLegible}.` : ""
    }`;
  }

  // Los pagos guardan la fecha como DD/MM/AAAA (también llega en ISO); si no se entiende, se cuenta desde hoy.
  const tentativa = sumarMeses(fechaPagoAIso(fechaPago) ?? hoyISO, 6);
  return `\n\nAún no tiene una próxima cita agendada — le sugerimos un control aproximadamente el ${formatFechaLarga(
    tentativa
  )} (6 meses después de esta visita). Contáctenos para agendarla.`;
}
