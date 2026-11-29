/** Rehacer el resumen de cobros (`config/finanzas`) desde los pagos reales de cada
 * expediente. El resumen se arma sumando cada pago al momento de registrarlo;
 * si alguno nunca pasó por ahí (fecha en otro formato, importado, registrado en
 * un flujo viejo...), el Corte de Caja y Fondos quedan cortos aunque el dinero
 * sí entró. Pura: recibe los pagos ya leídos. */

import { redondearDinero } from "./dinero";
import { fechaPagoAIso, sumarRango, type FinanzasConfig } from "./metas";
import { sumarRangoPagosRealizados, sumarRangoPorFormaPago } from "./fondosFinancieros";
import { claveDeResumen, type DeltasFinanzas } from "./finanzasIncrementos";
import type { Pago } from "./patientData";

export type ResultadoRecalculo = {
  /** Resumen reconstruido — conserva lo que no se calcula aquí (devoluciones). */
  nuevo: FinanzasConfig;
  pagosLeidos: number;
  /** Pagos cuya fecha no se entiende: no entran a ningún periodo. */
  sinFechaValida: number;
};

export function construirFinanzasDesdePagos(pagos: Pago[], actual: FinanzasConfig): ResultadoRecalculo {
  const porFecha: Record<string, number> = {};
  const porFechaYFormaPago: Record<string, Record<string, number>> = {};
  const porFechaYMedico: Record<string, Record<string, number>> = {};
  const porFechaMedicoYFormaPago: Record<string, Record<string, Record<string, number>>> = {};
  const pagosCountPorFecha: Record<string, number> = {};
  let sinFechaValida = 0;

  for (const p of pagos) {
    const iso = fechaPagoAIso(p.fecha);
    if (!iso) {
      sinFechaValida += 1;
      continue;
    }
    porFecha[iso] = (porFecha[iso] ?? 0) + p.total;
    pagosCountPorFecha[iso] = (pagosCountPorFecha[iso] ?? 0) + 1;
    // Mismas claves que usa la suma al vuelo (calcularDeltasFinanzas): un
    // pago sin médico o sin forma de pago cae en el mismo cajón por los dos
    // caminos, y la reconstrucción no puede terminar en un documento con un
    // nombre de campo vacío, que Firestore rechaza.
    const claveForma = claveDeResumen(p.formaPago);
    const claveMedico = claveDeResumen(p.medico);
    const forma = (porFechaYFormaPago[iso] ??= {});
    forma[claveForma] = (forma[claveForma] ?? 0) + p.total;
    const medico = (porFechaYMedico[iso] ??= {});
    medico[claveMedico] = (medico[claveMedico] ?? 0) + p.total;
    const delMedico = ((porFechaMedicoYFormaPago[iso] ??= {})[claveMedico] ??= {});
    delMedico[claveForma] = (delMedico[claveForma] ?? 0) + p.total;
  }

  const redondear = <T extends Record<string, number>>(m: T) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, redondearDinero(v)]));
  const redondearDoble = (m: Record<string, Record<string, number>>) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, redondear(v)]));

  return {
    nuevo: {
      ...actual,
      porFecha: redondear(porFecha),
      porFechaYFormaPago: redondearDoble(porFechaYFormaPago),
      porFechaYMedico: redondearDoble(porFechaYMedico),
      porFechaMedicoYFormaPago: Object.fromEntries(Object.entries(porFechaMedicoYFormaPago).map(([k, v]) => [k, redondearDoble(v)])),
      pagosCountPorFecha,
    },
    pagosLeidos: pagos.length,
    sinFechaValida,
  };
}

/** Lo cobrado entre dos fechas según un resumen (efectivo + electrónico). */
export function cobradoEnRango(f: FinanzasConfig, desde: Date, hasta: Date): number {
  const r = sumarRangoPorFormaPago(f.porFechaYFormaPago ?? {}, desde, hasta);
  return redondearDinero(r.efectivo + r.electronico);
}

/** Total histórico de un resumen. */
export function cobradoTotal(f: FinanzasConfig): number {
  return redondearDinero(Object.values(f.porFecha ?? {}).reduce((s, v) => s + v, 0));
}

export { sumarRango };

// ---------- Completar el resumen sin quitar nada ----------

/** ¿El resumen de cobros y la bitácora de Pagos realizados (lo que ve Reportes → Pagos) suman distinto desde que existe la
 * bitácora? Es la señal barata de que un cobro quedó fuera del resumen; no dice cuál ni de cuánto. */
export function resumenDesalineadoConBitacora(
  finanzas: FinanzasConfig,
  bitacora: { pago: { fecha: string; formaPago: string; total: number } }[],
  desdeISO: string
): boolean {
  if (bitacora.length === 0) return false;
  const desde = new Date(`${desdeISO}T00:00:00`);
  const hasta = new Date(8640000000000000);
  const enResumen = sumarRangoPorFormaPago(finanzas.porFechaYFormaPago ?? {}, desde, hasta);
  const enBitacora = sumarRangoPagosRealizados(bitacora, desde, hasta);
  return Math.abs(enResumen.efectivo - enBitacora.efectivo) >= 0.01 || Math.abs(enResumen.electronico - enBitacora.electronico) >= 0.01;
}

export type DeltasParaCompletar = DeltasFinanzas;

/** Lo que le FALTA al resumen guardado respecto de los pagos reales, celda por celda (fecha, médico, forma de pago):
 * solo cantidades positivas. Si el resumen trae MÁS que los pagos en alguna celda, se deja tal cual: completar nunca
 * resta ni borra nada. Se aplica como incremento atómico (igual que cada pago nuevo), así que no pisa lo que otro
 * aparato esté sumando al mismo tiempo. `faltante` es la suma de pesos que se agregan por día. */
export function deltasParaCompletar(guardado: FinanzasConfig, real: FinanzasConfig): { deltas: DeltasFinanzas | null; faltante: number } {
  const falta = (g: number | undefined, r: number) => redondearDinero(r - (g ?? 0));

  const plano = (g: Record<string, number> | undefined, r: Record<string, number> | undefined) => {
    const salida: Record<string, number> = {};
    for (const [k, v] of Object.entries(r ?? {})) {
      const d = falta(g?.[k], v);
      if (d > 0) salida[k] = d;
    }
    return salida;
  };
  const doble = (g: Record<string, Record<string, number>> | undefined, r: Record<string, Record<string, number>> | undefined) => {
    const salida: Record<string, Record<string, number>> = {};
    for (const [k, interno] of Object.entries(r ?? {})) {
      const d = plano(g?.[k], interno);
      if (Object.keys(d).length > 0) salida[k] = d;
    }
    return salida;
  };
  const triple = (
    g: Record<string, Record<string, Record<string, number>>> | undefined,
    r: Record<string, Record<string, Record<string, number>>> | undefined
  ) => {
    const salida: Record<string, Record<string, Record<string, number>>> = {};
    for (const [k, interno] of Object.entries(r ?? {})) {
      const d = doble(g?.[k], interno);
      if (Object.keys(d).length > 0) salida[k] = d;
    }
    return salida;
  };

  const deltas: DeltasFinanzas = {
    porFecha: plano(guardado.porFecha, real.porFecha),
    pagosCountPorFecha: plano(guardado.pagosCountPorFecha, real.pagosCountPorFecha ?? {}),
    porFechaYFormaPago: doble(guardado.porFechaYFormaPago, real.porFechaYFormaPago),
    porFechaYMedico: doble(guardado.porFechaYMedico, real.porFechaYMedico),
    porFechaMedicoYFormaPago: triple(guardado.porFechaMedicoYFormaPago, real.porFechaMedicoYFormaPago),
  };
  const hayAlgo = Object.values(deltas).some((m) => Object.keys(m).length > 0);
  const faltante = redondearDinero(Object.values(deltas.porFecha).reduce((s, v) => s + v, 0));
  return { deltas: hayAlgo ? deltas : null, faltante };
}
