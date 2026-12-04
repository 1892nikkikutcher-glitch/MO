/** Instalación asistida: el consultorio pide que MO se lo deje listo (datos importados, agenda y catálogo
 * revisados) en una llamada o por WhatsApp. La solicitud viaja como una sugerencia de categoría "instalacion"
 * (ver /api/sugerencias), así llega al Panel de administrador junto con lo que ya se atiende ahí. */

export const ORIGEN_DATOS = [
  { id: "excel", etiqueta: "Excel o una hoja de cálculo" },
  { id: "software", etiqueta: "Otro sistema o software dental" },
  { id: "papel", etiqueta: "Papel, libreta o expedientes físicos" },
  { id: "nada", etiqueta: "Todavía no llevo registro" },
] as const;
export type OrigenDatos = (typeof ORIGEN_DATOS)[number]["id"];

export const RANGOS_PACIENTES = ["Menos de 50", "50 a 200", "200 a 1,000", "Más de 1,000"] as const;

export const FORMAS_CONTACTO = [
  { id: "whatsapp", etiqueta: "Por WhatsApp" },
  { id: "videollamada", etiqueta: "Por videollamada" },
] as const;
export type FormaContacto = (typeof FORMAS_CONTACTO)[number]["id"];

export const HORARIOS = ["Mañana", "Tarde", "Noche", "Cualquier horario"] as const;

export type SolicitudInstalacion = {
  nombre: string;
  whatsapp: string;
  origen: OrigenDatos;
  pacientes: (typeof RANGOS_PACIENTES)[number];
  forma: FormaContacto;
  horario: (typeof HORARIOS)[number];
  nota: string;
};

export function soloDigitos(telefono: string): string {
  return telefono.replace(/\D/g, "");
}

/** Lo mínimo para poder contactar: nombre y un WhatsApp de al menos 10 dígitos. Devuelve el motivo o null. */
export function problemaDeSolicitud(s: Pick<SolicitudInstalacion, "nombre" | "whatsapp">): string | null {
  if (!s.nombre.trim()) return "Escribe tu nombre.";
  if (soloDigitos(s.whatsapp).length < 10) return "Escribe tu número de WhatsApp a 10 dígitos para poder contactarte.";
  return null;
}

/** El mensaje que ve el administrador (máximo 2000 caracteres: el tope de /api/sugerencias). */
export function armarMensajeInstalacion(s: SolicitudInstalacion): string {
  const origen = ORIGEN_DATOS.find((o) => o.id === s.origen)?.etiqueta ?? s.origen;
  const forma = FORMAS_CONTACTO.find((f) => f.id === s.forma)?.etiqueta ?? s.forma;
  const lineas = [
    "SOLICITUD DE INSTALACIÓN ASISTIDA",
    `Nombre: ${s.nombre.trim()}`,
    `WhatsApp: ${soloDigitos(s.whatsapp)}`,
    `Hoy lleva sus pacientes en: ${origen}`,
    `Pacientes aproximados: ${s.pacientes}`,
    `Prefiere que lo contacten: ${forma}`,
    `Horario preferido: ${s.horario}`,
  ];
  if (s.nota.trim()) lineas.push(`Notas: ${s.nota.trim()}`);
  return lineas.join("\n").slice(0, 2000);
}
