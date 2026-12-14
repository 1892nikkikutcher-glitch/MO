import { describe, expect, it } from "vitest";
import { repartirAbono } from "../excedentePago";

describe("repartirAbono", () => {
  it("$600 capturados sobre $570 pendientes: se aplican $570 y exceden $30 (el monto capturado se conserva)", () => {
    expect(repartirAbono(600, 570)).toEqual({ capturado: 600, aplicado: 570, exceso: 30 });
  });

  it("un monto que cabe se aplica completo y no deja excedente", () => {
    expect(repartirAbono(150, 390)).toEqual({ capturado: 150, aplicado: 150, exceso: 0 });
    expect(repartirAbono(570, 570)).toEqual({ capturado: 570, aplicado: 570, exceso: 0 });
  });

  it("los centavos no generan excedentes falsos por punto flotante", () => {
    expect(repartirAbono(100.1 + 200.2, 300.3).exceso).toBe(0);
    expect(repartirAbono(60.15, 60.15)).toEqual({ capturado: 60.15, aplicado: 60.15, exceso: 0 });
  });

  it("un monto negativo o inválido no aplica nada", () => {
    expect(repartirAbono(-5, 100)).toEqual({ capturado: 0, aplicado: 0, exceso: 0 });
    expect(repartirAbono(Number.NaN, 100)).toEqual({ capturado: 0, aplicado: 0, exceso: 0 });
  });

  it("si el saldo vigente bajó (otro cobro entró antes), lo capturado antes ahora excede", () => {
    expect(repartirAbono(570, 400)).toEqual({ capturado: 570, aplicado: 400, exceso: 170 });
  });
});
