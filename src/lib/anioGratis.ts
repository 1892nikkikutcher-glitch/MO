/** Lógica pura del "Año gratis" y de los referidos entre doctores. No toca Firebase: las rutas de servidor
 * (anioGratisServer.ts) y la pantalla comparten estas funciones para no desalinearse sobre cuándo vence algo. */

import { REFERIDOS } from "./planesConfig";
import { tieneCortesia, type ClinicInfo } from "./patientData";

/** Fecha LOCAL AAAA-MM-DD (nunca toISOString, que da la fecha en UTC y la corre unas horas). */
export function hoyLocalIso(fecha: Date = new Date()): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
}

export function sumarDias(iso: string, dias: number): string {
  const f = new Date(`${iso}T00:00:00`);
  f.setDate(f.getDate() + dias);
  return hoyLocalIso(f);
}

function diasEntre(desdeIso: string, hastaIso: string): number {
  const a = new Date(`${desdeIso}T00:00:00`).getTime();
  const b = new Date(`${hastaIso}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export type TipoCuenta = NonNullable<ClinicInfo["tipoCuenta"]>;

/** Lo que llega del navegador (o del almacenamiento) puede ser cualquier cosa: solo se acepta uno de los dos valores. */
export function normalizarTipoCuenta(valor: unknown): TipoCuenta | undefined {
  return valor === "consultorio" || valor === "clinica" ? valor : undefined;
}

/** El año gratis y los días por referidos son solo para consultorios; el plan de Clínicas (3 o más unidades) no los lleva. */
export function aplicaBeneficioDeLanzamiento(clinica: Pick<ClinicInfo, "tipoCuenta"> | null | undefined): boolean {
  return clinica?.tipoCuenta !== "clinica";
}

type ConAnioGratis = Pick<ClinicInfo, "anioGratisHasta">;

/** true mientras la fecha de término del año gratis no haya pasado (el último día cuenta completo). */
export function anioGratisVigente(clinica: ConAnioGratis | null | undefined, hoy: string = hoyLocalIso()): boolean {
  const hasta = clinica?.anioGratisHasta;
  if (!hasta) return false;
  return hoy <= hasta;
}

/** Días que le quedan al beneficio (0 el último día; negativo = ya terminó; null = nunca tuvo). */
export function diasRestantesAnioGratis(clinica: ConAnioGratis | null | undefined, hoy: string = hoyLocalIso()): number | null {
  const hasta = clinica?.anioGratisHasta;
  if (!hasta) return null;
  return diasEntre(hoy, hasta);
}

/** Acceso sin pagar: cortesía del administrador o año gratis vigente. Es lo que el bloqueo de "prueba vencida"
 * consulta antes de cerrar la puerta. */
export function tieneAccesoSinPagar(
  clinica: Pick<ClinicInfo, "cortesia" | "anioGratisHasta"> | null | undefined,
  hoy: string = hoyLocalIso()
): boolean {
  return tieneCortesia(clinica) || anioGratisVigente(clinica, hoy);
}

/** Lugares que quedan en la campaña (nunca negativo). */
export function lugaresRestantes(cupo: number, tomados: number): number {
  return Math.max(0, cupo - Math.max(0, tomados));
}

// --- Códigos de referido -------------------------------------------------------------------------------------

/** Sin 0/O ni 1/I/L para que no se confundan al dictarlos por teléfono o WhatsApp. */
const ALFABETO_CODIGO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generarCodigoReferido(azar: () => number = Math.random, largo = 6): string {
  let codigo = "";
  for (let i = 0; i < largo; i++) codigo += ALFABETO_CODIGO[Math.floor(azar() * ALFABETO_CODIGO.length)];
  return codigo;
}

/** Deja solo letras/números en mayúsculas; un código mal escrito nunca debe tronar, solo no encontrarse. */
export function normalizarCodigoReferido(texto: unknown): string {
  if (typeof texto !== "string") return "";
  return texto.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

export function enlaceDeReferido(origen: string, codigo: string): string {
  let base = origen;
  try {
    base = new URL(origen).origin;
  } catch {
    // se usa tal cual
  }
  return `${base}/?ref=${encodeURIComponent(codigo)}`;
}

/** ¿Todavía puede esta clínica aplicar un código de referido? Solo si es nueva (para que no se use en cuentas que
 * ya llevaban tiempo) y no tiene ya un referido. */
export function puedeAplicarReferido(
  clinica: Pick<ClinicInfo, "creadoEl" | "referidoPor"> | null | undefined,
  hoy: string = hoyLocalIso()
): boolean {
  if (!clinica || clinica.referidoPor) return false;
  if (!clinica.creadoEl) return false;
  const dias = diasEntre(clinica.creadoEl, hoy);
  return dias >= 0 && dias <= REFERIDOS.ventanaParaAplicarCodigoDias;
}

/** Suma `dias` gratis a una clínica por un referido activado, respetando el tope de días ganados por referidos.
 * Si el beneficio ya venció (o no existe), cuenta desde hoy. */
export function aplicarDiasPorReferido(
  clinica: Pick<ClinicInfo, "anioGratisHasta" | "diasGanadosReferidos">,
  dias: number,
  hoy: string = hoyLocalIso()
): { anioGratisHasta: string; diasGanadosReferidos: number; diasAplicados: number } {
  const ganados = clinica.diasGanadosReferidos ?? 0;
  const diasAplicados = Math.max(0, Math.min(dias, REFERIDOS.topeDiasPorReferidos - ganados));
  const base = clinica.anioGratisHasta && clinica.anioGratisHasta >= hoy ? clinica.anioGratisHasta : hoy;
  return {
    anioGratisHasta: diasAplicados > 0 ? sumarDias(base, diasAplicados) : clinica.anioGratisHasta ?? "",
    diasGanadosReferidos: ganados + diasAplicados,
    diasAplicados,
  };
}
