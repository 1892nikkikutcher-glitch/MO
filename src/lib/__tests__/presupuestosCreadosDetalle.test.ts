import { describe, expect, it } from "vitest";
import { esServicioRealizado, serviciosRealizadosEnDetalle, type PresupuestoCreadoEntry } from "../presupuestosCreadosDetalle";

const e = (id: string, total: number, fecha: string): PresupuestoCreadoEntry => ({ id, patientId: "p", patientName: "Ana", folio: id.slice(-6), total, fecha });

describe("servicios cobrados que no son presupuestos", () => {
  it("se reconocen por su id", () => {
    expect(esServicioRealizado("serv-cita-1732900000000")).toBe(true);
    expect(esServicioRealizado("1732900000000")).toBe(false);
  });

  it("separa cantidad y valor, en todo el detalle o en un rango", () => {
    const entradas = [e("serv-a", 390, "2026-11-27"), e("serv-b", 580, "2026-11-25"), e("normal", 700, "2026-11-27")];
    expect(serviciosRealizadosEnDetalle(entradas)).toEqual({ cantidad: 2, valor: 970 });
    expect(serviciosRealizadosEnDetalle(entradas, { desdeISO: "2026-11-27", hastaISO: "2026-11-27" })).toEqual({ cantidad: 1, valor: 390 });
  });

  it("sin servicios no resta nada", () => {
    expect(serviciosRealizadosEnDetalle([e("normal", 700, "2026-11-27")])).toEqual({ cantidad: 0, valor: 0 });
  });
});
