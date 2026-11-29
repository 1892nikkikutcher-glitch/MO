import { describe, expect, it } from "vitest";
import { construirFinanzasDesdePagos, deltasParaCompletar, resumenDesalineadoConBitacora } from "../finanzasRecalculo";
import { aIncrementos } from "../finanzasIncrementos";
import { finanzasInicial, type FinanzasConfig } from "../metas";
import type { Pago } from "../patientData";

const pago = (id: string, fecha: string, total: number, formaPago: string, medico: string): Pago => ({
  id, fecha, medico, formaPago, lineas: [], total, facturar: false, firma: null,
});

const PAGOS = [
  pago("1", "05/11/2026", 8000, "Efectivo", "Dr. Enrique"),
  pago("2", "06/11/2026", 5000, "Transferencia", "Dr. Enrique"),
  pago("3", "07/11/2026", 3000, "Efectivo", "Dr. Nicolás"),
];
const real = () => construirFinanzasDesdePagos(PAGOS, finanzasInicial).nuevo;

/** Aplica los incrementos como lo haría Firestore (suma sobre lo guardado). */
const sumarIncrementos = (g: FinanzasConfig, d: Record<string, unknown>): FinanzasConfig => {
  const copia = JSON.parse(JSON.stringify(g)) as Record<string, unknown>;
  const aplicar = (dest: Record<string, unknown>, delta: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(delta)) {
      if (typeof v === "number") dest[k] = ((dest[k] as number) ?? 0) + v;
      else aplicar((dest[k] ??= {}) as Record<string, unknown>, v as Record<string, unknown>);
    }
  };
  aplicar(copia, aIncrementos(d, (n) => n) as Record<string, unknown>);
  return copia as unknown as FinanzasConfig;
};

describe("completar el resumen sin quitar nada", () => {
  it("si el resumen está corto en forma de pago, agrega lo que falta y deja igual lo demás", () => {
    const r = real();
    const corto: FinanzasConfig = { ...r, porFechaYFormaPago: { "2026-11-07": { Efectivo: 3000 } } };
    const { deltas, faltante } = deltasParaCompletar(corto, r);
    expect(deltas?.porFechaYFormaPago).toEqual({ "2026-11-05": { Efectivo: 8000 }, "2026-11-06": { Transferencia: 5000 } });
    expect(deltas?.porFecha).toEqual({}); // el total por día ya estaba bien
    expect(faltante).toBe(0);
    const arreglado = sumarIncrementos(corto, deltas as never);
    expect(arreglado.porFechaYFormaPago).toEqual(r.porFechaYFormaPago);
    expect(arreglado.porFechaMedicoYFormaPago).toEqual(r.porFechaMedicoYFormaPago);
  });

  it("cuenta en pesos lo que faltaba por día", () => {
    const r = real();
    const { faltante } = deltasParaCompletar({ ...finanzasInicial }, r);
    expect(faltante).toBe(16000);
  });

  it("nunca resta: si el resumen trae más que los pagos, lo deja como está", () => {
    const r = real();
    const de_mas: FinanzasConfig = {
      ...r,
      porFecha: { ...r.porFecha, "2026-11-05": 9999 },
      porFechaYFormaPago: { ...r.porFechaYFormaPago, "2026-11-05": { Efectivo: 9999, Cheque: 100 } },
    };
    const { deltas } = deltasParaCompletar(de_mas, r);
    expect(deltas).toBeNull();
  });

  it("si ya cuadra no hay nada que hacer", () => {
    const r = real();
    expect(deltasParaCompletar(r, r).deltas).toBeNull();
  });

  it("detecta el resumen que no coincide con la bitácora", () => {
    const r = real();
    const bitacora = PAGOS.map((p) => ({ pago: p }));
    expect(resumenDesalineadoConBitacora(r, bitacora, "2026-09-22")).toBe(false);
    expect(resumenDesalineadoConBitacora({ ...r, porFechaYFormaPago: { "2026-11-07": { Efectivo: 3000 } } }, bitacora, "2026-09-22")).toBe(true);
    expect(resumenDesalineadoConBitacora(finanzasInicial, [], "2026-09-22")).toBe(false);
  });
});
