/** Todo presupuesto creado, con su paciente y folio, mantenido de forma
 * incremental — mismo patrón que `presupuestosPendientesDetalle.ts` y
 * `laboratoriosPendientes.ts`: solo refleja la realidad desde que se creó
 * este rollup, no es un recálculo retroactivo de los presupuestos ya
 * existentes. A diferencia de `presupuestosPendientesDetalle`, esta entrada
 * NO se quita cuando cambia el `estado` del presupuesto — trackea "fue
 * creado", no "está pendiente"; solo se quita si el presupuesto se elimina.
 * Habilita el detalle clicable de "Presupuestado (periodo)" y "Valor
 * Presupuestado (histórico)" del Dashboard. */

export type PresupuestoCreadoEntry = {
  id: string;
  patientId: string;
  patientName: string;
  folio: string;
  total: number;
  fecha: string;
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

/** Cuánto de lo "creado" son en realidad servicios cobrados (cantidad y valor), opcionalmente solo de un rango de fechas
 * (ISO, ambos extremos incluidos). Es lo que hay que restar a los totales para quedarse con lo presupuestado de verdad. */
export function serviciosRealizadosEnDetalle(
  entradas: PresupuestoCreadoEntry[],
  rango?: { desdeISO: string; hastaISO: string }
): { cantidad: number; valor: number } {
  const servicios = entradas.filter((e) => esServicioRealizado(e.id) && (!rango || (e.fecha >= rango.desdeISO && e.fecha <= rango.hastaISO)));
  return { cantidad: servicios.length, valor: servicios.reduce((s, e) => s + e.total, 0) };
}
