/** Lo que hay que SUMARLE a `config/estadisticas` cuando cambian los
 * presupuestos, los pagos o las órdenes de laboratorio.
 *
 * POR QUÉ UN DELTA Y NO LA CIFRA FINAL
 *
 * Mismo problema que ya se resolvió para `config/finanzas` (ver
 * `finanzasIncrementos.ts`): cada dispositivo tomaba su copia en memoria del
 * documento, le sumaba el cambio y escribía el resultado. Con dos dispositivos
 * (o uno sin internet que luego se reconecta) el segundo en guardar borraba lo
 * del primero y el contador del Inicio quedaba mal para siempre.
 *
 * Aquí solo se calcula CUÁNTO CAMBIA. Quien escribe convierte cada número en un
 * incremento atómico de Firestore (`aIncrementos` de `finanzasIncrementos.ts`),
 * que suma del lado del servidor sobre lo que de verdad hay guardado. */

import { redondearDinero } from "./dinero";
import { fechaPagoAIso } from "./metas";
import type { EstadoPresupuesto, SavedBudget } from "./patientData";

type EstadoContado = Exclude<EstadoPresupuesto, "no_elegida">;

const ESTADOS: EstadoContado[] = ["pendiente", "aceptado", "rechazado", "expirado"];

export type DeltasEstadisticas = {
  totalPresupuestado?: number;
  pagosCount?: number;
  laboratoriosPendientesCount?: number;
  presupuestosPorMes?: Record<string, number>;
  presupuestosPorFecha?: Record<string, { cantidad: number; valor: number }>;
  /** Siempre trae los cuatro estados cuando viene: el Dashboard los lee todos. */
  presupuestosPorEstado?: Record<EstadoContado, { cantidad: number; valor: number }>;
};

/** Una alternativa que el paciente no eligió cuenta como "no aceptada". */
function estadoDe(p: SavedBudget): EstadoContado {
  const e = p.estado ?? "pendiente";
  return e === "no_elegida" ? "rechazado" : e;
}

/** Cuánto cambian las estadísticas al pasar la lista de presupuestos de un
 * paciente de `prevArr` a `next` (alta, edición o baja). `null` si no cambia
 * ninguna cifra. */
export function calcularDeltasPresupuestos(prevArr: SavedBudget[], next: SavedBudget[]): DeltasEstadisticas | null {
  const salida: DeltasEstadisticas = {};

  const deltaTotal = redondearDinero(next.reduce((s, p) => s + p.total, 0) - prevArr.reduce((s, p) => s + p.total, 0));
  if (deltaTotal !== 0) salida.totalPresupuestado = deltaTotal;

  const dias = (arr: SavedBudget[]) => arr.map((p) => ({ dia: fechaPagoAIso(p.fecha) ?? "", valor: p.total })).filter((p) => p.dia);
  const diasPrev = dias(prevArr);
  const diasNext = dias(next);

  const porMes: Record<string, number> = {};
  for (const { dia } of diasNext) porMes[dia.slice(0, 7)] = (porMes[dia.slice(0, 7)] ?? 0) + 1;
  for (const { dia } of diasPrev) porMes[dia.slice(0, 7)] = (porMes[dia.slice(0, 7)] ?? 0) - 1;
  const presupuestosPorMes = Object.fromEntries(Object.entries(porMes).filter(([, v]) => v !== 0));
  if (Object.keys(presupuestosPorMes).length > 0) salida.presupuestosPorMes = presupuestosPorMes;

  const porFecha: Record<string, { cantidad: number; valor: number }> = {};
  const sumar = (lista: typeof diasNext, signo: 1 | -1) => {
    for (const { dia, valor } of lista) {
      const actual = (porFecha[dia] ??= { cantidad: 0, valor: 0 });
      actual.cantidad += signo;
      actual.valor += signo * valor;
    }
  };
  sumar(diasNext, 1);
  sumar(diasPrev, -1);
  const presupuestosPorFecha: Record<string, { cantidad: number; valor: number }> = {};
  for (const [dia, d] of Object.entries(porFecha)) {
    const valor = redondearDinero(d.valor);
    if (d.cantidad !== 0 || valor !== 0) presupuestosPorFecha[dia] = { cantidad: d.cantidad, valor };
  }
  if (Object.keys(presupuestosPorFecha).length > 0) salida.presupuestosPorFecha = presupuestosPorFecha;

  const porEstado = Object.fromEntries(
    ESTADOS.map((estado) => [
      estado,
      {
        cantidad: next.filter((p) => estadoDe(p) === estado).length - prevArr.filter((p) => estadoDe(p) === estado).length,
        valor: redondearDinero(
          next.filter((p) => estadoDe(p) === estado).reduce((s, p) => s + p.total, 0) -
            prevArr.filter((p) => estadoDe(p) === estado).reduce((s, p) => s + p.total, 0)
        ),
      },
    ])
  ) as Record<EstadoContado, { cantidad: number; valor: number }>;
  if (ESTADOS.some((e) => porEstado[e].cantidad !== 0 || porEstado[e].valor !== 0)) salida.presupuestosPorEstado = porEstado;

  return Object.keys(salida).length > 0 ? salida : null;
}

export function deltaPagosCount(delta: number): DeltasEstadisticas | null {
  return delta !== 0 ? { pagosCount: delta } : null;
}

export function deltaLaboratoriosPendientes(delta: number): DeltasEstadisticas | null {
  return delta !== 0 ? { laboratoriosPendientesCount: delta } : null;
}
