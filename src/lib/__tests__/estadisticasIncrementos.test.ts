import { describe, expect, it } from "vitest";
import { aIncrementos } from "../finanzasIncrementos";
import { calcularDeltasPresupuestos, deltaLaboratoriosPendientes, deltaPagosCount } from "../estadisticasIncrementos";
import type { SavedBudget } from "../patientData";

function presupuesto(id: string, total: number, fecha = "2026-12-18", estado?: SavedBudget["estado"]): SavedBudget {
  return { id, folio: id, fecha, total, items: [], ...(estado ? { estado } : {}) } as unknown as SavedBudget;
}

describe("calcularDeltasPresupuestos", () => {
  it("un presupuesto nuevo suma total, mes, día y estado pendiente", () => {
    const d = calcularDeltasPresupuestos([], [presupuesto("a", 1500)]);
    expect(d).toEqual({
      totalPresupuestado: 1500,
      presupuestosPorMes: { "2026-12": 1 },
      presupuestosPorFecha: { "2026-12-18": { cantidad: 1, valor: 1500 } },
      presupuestosPorEstado: {
        pendiente: { cantidad: 1, valor: 1500 },
        aceptado: { cantidad: 0, valor: 0 },
        rechazado: { cantidad: 0, valor: 0 },
        expirado: { cantidad: 0, valor: 0 },
      },
    });
  });

  it("sin cambios no hay nada que sumar", () => {
    const a = presupuesto("a", 100);
    expect(calcularDeltasPresupuestos([a], [a])).toBeNull();
  });

  it("aceptar un presupuesto mueve cantidad y valor entre estados, sin tocar el total", () => {
    const d = calcularDeltasPresupuestos([presupuesto("a", 800)], [presupuesto("a", 800, "2026-12-18", "aceptado")]);
    expect(d?.totalPresupuestado).toBeUndefined();
    expect(d?.presupuestosPorMes).toBeUndefined();
    expect(d?.presupuestosPorEstado?.pendiente).toEqual({ cantidad: -1, valor: -800 });
    expect(d?.presupuestosPorEstado?.aceptado).toEqual({ cantidad: 1, valor: 800 });
  });

  it("una alternativa no elegida cuenta como rechazada", () => {
    const d = calcularDeltasPresupuestos([presupuesto("a", 300)], [presupuesto("a", 300, "2026-12-18", "no_elegida")]);
    expect(d?.presupuestosPorEstado?.rechazado).toEqual({ cantidad: 1, valor: 300 });
  });

  it("borrar un presupuesto resta", () => {
    const d = calcularDeltasPresupuestos([presupuesto("a", 100), presupuesto("b", 50)], [presupuesto("a", 100)]);
    expect(d?.totalPresupuestado).toBe(-50);
    expect(d?.presupuestosPorMes).toEqual({ "2026-12": -1 });
  });

  it("cambiar el monto sin cambiar el mes no toca el conteo del mes", () => {
    const d = calcularDeltasPresupuestos([presupuesto("a", 100)], [presupuesto("a", 250)]);
    expect(d?.totalPresupuestado).toBe(150);
    expect(d?.presupuestosPorMes).toBeUndefined();
    expect(d?.presupuestosPorFecha).toEqual({ "2026-12-18": { cantidad: 0, valor: 150 } });
  });

  it("cambiar la fecha de mes mueve el conteo de un mes al otro", () => {
    const d = calcularDeltasPresupuestos([presupuesto("a", 100, "2026-11-30")], [presupuesto("a", 100, "2026-12-01")]);
    expect(d?.presupuestosPorMes).toEqual({ "2026-11": -1, "2026-12": 1 });
  });

  it("no acumula errores de punto flotante en el dinero", () => {
    const d = calcularDeltasPresupuestos([], [presupuesto("a", 0.1), presupuesto("b", 0.2)]);
    expect(d?.totalPresupuestado).toBe(0.3);
  });
});

describe("deltas de conteos", () => {
  it("cero no escribe nada", () => {
    expect(deltaPagosCount(0)).toBeNull();
    expect(deltaLaboratoriosPendientes(0)).toBeNull();
  });
  it("distinto de cero se manda tal cual", () => {
    expect(deltaPagosCount(1)).toEqual({ pagosCount: 1 });
    expect(deltaLaboratoriosPendientes(-2)).toEqual({ laboratoriosPendientesCount: -2 });
  });
});

describe("dos dispositivos suman sin pisarse", () => {
  // Simulación del servidor: cada incremento se suma sobre lo guardado, no sobre la copia de quien escribe.
  function servidor(inicial: Record<string, unknown>) {
    const aplicar = (nodo: Record<string, unknown>, destino: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(nodo)) {
        if (v && typeof v === "object" && "suma" in (v as object)) destino[k] = ((destino[k] as number) ?? 0) + (v as { suma: number }).suma;
        else {
          destino[k] = (destino[k] as Record<string, unknown>) ?? {};
          aplicar(v as Record<string, unknown>, destino[k] as Record<string, unknown>);
        }
      }
    };
    return { doc: inicial, escribir: (carga: Record<string, unknown>) => aplicar(carga, inicial) };
  }

  it("el celular y la computadora crean un presupuesto cada uno al mismo tiempo", () => {
    const s = servidor({ totalPresupuestado: 1000, pagosCount: 4 });
    const celular = calcularDeltasPresupuestos([], [presupuesto("a", 200)])!;
    const compu = calcularDeltasPresupuestos([], [presupuesto("b", 300)])!;
    s.escribir(aIncrementos(celular as Record<string, unknown>, (n) => ({ suma: n })));
    s.escribir(aIncrementos(compu as Record<string, unknown>, (n) => ({ suma: n })));
    expect(s.doc.totalPresupuestado).toBe(1500);
    expect((s.doc.presupuestosPorMes as Record<string, number>)["2026-12"]).toBe(2);
  });
});
