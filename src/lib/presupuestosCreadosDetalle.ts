/** Todo presupuesto creado, con su paciente y folio, mantenido de forma
 * incremental — mismo patrón que `presupuestosPendientesDetalle.ts` y
 * `laboratoriosPendientes.ts`: solo refleja la realidad desde que se creó
 * este rollup, no es un recálculo retroactivo de los presupuestos ya
 * existentes. A diferencia de `presupuestosPendientesDetalle`, esta entrada
 * NO se quita cuando cambia el `estado` del presupuesto ni cuando se cobra: se
 * le marca `cobrado` y el Dashboard la deja de mostrar como "presupuestado".
 * Solo se quita si el presupuesto se elimina.
 * Habilita el detalle clicable de "Presupuestado (periodo)" y "Valor
 * Presupuestado (histórico)" del Dashboard. */

import { calcularRenglones } from "./cuentaPaciente";
import type { DevolucionPago, Pago, SavedBudget } from "./patientData";

export type PresupuestoCreadoEntry = {
  id: string;
  patientId: string;
  patientName: string;
  folio: string;
  total: number;
  fecha: string;
  /** El presupuesto ya se pagó por completo: deja de contar como "presupuestado" en el Dashboard. Ausente en entradas viejas
   * que aún no se han revisado contra los pagos. */
  cobrado?: boolean;
};

export type PresupuestosCreadosDetalleConfig = {
  porPresupuesto: Record<string, PresupuestoCreadoEntry>;
};

export const presupuestosCreadosDetalleInicial: PresupuestosCreadosDetalleConfig = {
  porPresupuesto: {},
};

/** Un servicio realizado se registra solo, al cobrar algo que no estaba presupuestado (por ejemplo, cobrar desde la cita):
 * su id empieza con "serv-" (ver `idServicio` en cuentaPaciente.ts). No es un presupuesto: nadie lo cotizó, ya se hizo y
 * ya se cobró, así que no cuenta como "presupuestado" en el Dashboard. */
export const esServicioRealizado = (id: string) => id.startsWith("serv-");

/** ¿Debe contar como "presupuestado" pendiente en el Dashboard? No si es un servicio cobrado ni si ya se pagó por completo. */
export const cuentaComoPresupuestado = (e: PresupuestoCreadoEntry) => !esServicioRealizado(e.id) && e.cobrado !== true;

/** Cuánto de lo "creado" ya no cuenta como presupuestado (servicios cobrados y presupuestos pagados por completo): cantidad y
 * valor, opcionalmente solo de un rango de fechas (ISO, ambos extremos incluidos). Es lo que hay que restar a los totales. */
export function quitadoDelPresupuestado(
  entradas: PresupuestoCreadoEntry[],
  rango?: { desdeISO: string; hastaISO: string }
): { cantidad: number; valor: number } {
  const fuera = entradas.filter((e) => !cuentaComoPresupuestado(e) && (!rango || (e.fecha >= rango.desdeISO && e.fecha <= rango.hastaISO)));
  return { cantidad: fuera.length, valor: fuera.reduce((s, e) => s + e.total, 0) };
}

/** Un presupuesto está cobrado cuando todo lo que sigue vigente en él (sin lo rechazado, lo que el paciente no eligió ni lo
 * cancelado) ya está pagado por completo, y se pagó algo. Un plan con tratamientos aún sin pagar no está cobrado. */
export function presupuestoCobrado(presupuesto: SavedBudget, pagos: Pago[], devoluciones: DevolucionPago[] = []): boolean {
  const vigentes = calcularRenglones([presupuesto], pagos, devoluciones).filter(
    (r) => r.decision !== "rechazado" && r.decision !== "no_elegida" && r.avance !== "cancelado"
  );
  return vigentes.length > 0 && vigentes.some((r) => r.pagado > 0) && vigentes.every((r) => r.pagado >= r.price - 0.005);
}

/** Qué entradas del detalle cambian su marca de cobrado con los pagos actuales de un paciente (id → nuevo valor): las cuyo
 * valor guardado es distinto y, aunque la copia que se tiene del detalle todavía no la traiga (se acaba de crear en este
 * mismo movimiento), las que quedan cobradas. Quien aplica los cambios ignora las que de verdad no existan. */
export function cobradosQueCambian(
  porPresupuesto: Record<string, PresupuestoCreadoEntry>,
  presupuestos: SavedBudget[],
  pagos: Pago[],
  devoluciones: DevolucionPago[] = []
): Record<string, boolean> {
  const cambios: Record<string, boolean> = {};
  for (const p of presupuestos) {
    if (esServicioRealizado(p.id)) continue;
    const entrada = porPresupuesto[p.id];
    const cobrado = presupuestoCobrado(p, pagos, devoluciones);
    if (!entrada ? cobrado : entrada.cobrado !== cobrado) cambios[p.id] = cobrado;
  }
  return cambios;
}

/** El detalle con las marcas de cobrado nuevas puestas (solo en entradas que ya existen). */
export function conCobradosAplicados(
  config: PresupuestosCreadosDetalleConfig,
  cambios: Record<string, boolean>
): PresupuestosCreadosDetalleConfig {
  const porPresupuesto = { ...config.porPresupuesto };
  for (const [id, cobrado] of Object.entries(cambios)) {
    if (porPresupuesto[id]) porPresupuesto[id] = { ...porPresupuesto[id], cobrado };
  }
  return { porPresupuesto };
}
