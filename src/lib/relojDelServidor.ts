/**
 * ¿La hora de este dispositivo está bien?
 *
 * Los cobros, las citas, los folios y las bitácoras se fechan con el reloj del
 * dispositivo. Con varios dispositivos, uno con la hora mal puesta (un celular
 * con la fecha manual, una pila de reloj agotada) mete cobros al día equivocado
 * en el corte de caja y ordena mal los movimientos. El latido contra el
 * servidor (`/api/ping`) ya trae la hora del servidor en el encabezado `Date`:
 * se compara con la del dispositivo y, si se alejan demasiado, se avisa.
 *
 * El encabezado `Date` solo trae segundos y el viaje tarda, así que se toma la
 * mitad del viaje como referencia y el umbral es de varios minutos: no es un
 * reloj atómico, solo detecta el desajuste que de verdad estorba.
 */

/** Diferencia (ms) a partir de la cual se avisa. */
export const UMBRAL_DESFASE_MS = 3 * 60_000;

/** Cuánto va el reloj del dispositivo respecto al del servidor: positivo = el dispositivo está ADELANTADO. `null` si la
 * respuesta no trae una fecha válida. */
export function calcularDesfaseDeReloj(inicioMs: number, finMs: number, encabezadoDate: string | null): number | null {
  if (!encabezadoDate) return null;
  const servidor = Date.parse(encabezadoDate);
  if (!Number.isFinite(servidor)) return null;
  const dispositivo = inicioMs + (finMs - inicioMs) / 2;
  return Math.round(dispositivo - servidor);
}

export function relojDesfasado(desfaseMs: number | null): boolean {
  return desfaseMs !== null && Math.abs(desfaseMs) >= UMBRAL_DESFASE_MS;
}

/** "5 minutos", "2 h 10 min", "1 día"… sin signo. */
export function textoDuracion(ms: number): string {
  const min = Math.round(Math.abs(ms) / 60_000);
  if (min < 60) return `${min} ${min === 1 ? "minuto" : "minutos"}`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  if (h < 24) return resto === 0 ? `${h} h` : `${h} h ${resto} min`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? "día" : "días"}`;
}
