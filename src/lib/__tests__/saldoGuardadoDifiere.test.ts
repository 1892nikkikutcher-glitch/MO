import { describe, expect, it } from "vitest";
import { saldoGuardadoDifiere } from "../saldosPendientes";

const calc = (totalPresupuestado: number, totalPagado: number) => ({
  totalPresupuestado,
  totalPagado,
  saldo: totalPresupuestado - totalPagado,
});

describe("saldoGuardadoDifiere", () => {
  it("coincide cuando lo guardado es igual a lo real", () => {
    expect(saldoGuardadoDifiere({ totalPresupuestado: 900, totalPagado: 300 }, calc(900, 300))).toBe(false);
  });

  it("detecta que el pago de otro dispositivo no quedó en el saldo guardado", () => {
    // El celular guardó 300 pagado; la computadora ya había cobrado otros 200 y su cifra se perdió.
    expect(saldoGuardadoDifiere({ totalPresupuestado: 900, totalPagado: 300 }, calc(900, 500))).toBe(true);
  });

  it("un paciente que ya no debe nada no debe estar en el mapa", () => {
    expect(saldoGuardadoDifiere({ totalPresupuestado: 900, totalPagado: 300 }, calc(900, 900))).toBe(true);
    expect(saldoGuardadoDifiere(undefined, calc(900, 900))).toBe(false);
  });

  it("un paciente que sí debe y no está en el mapa difiere", () => {
    expect(saldoGuardadoDifiere(undefined, calc(900, 100))).toBe(true);
  });

  it("tolera diferencias de centavos por redondeo", () => {
    expect(saldoGuardadoDifiere({ totalPresupuestado: 900.001, totalPagado: 299.999 }, calc(900, 300))).toBe(false);
  });

  it("saldo a favor (pagó de más) tampoco se queda en el mapa", () => {
    expect(saldoGuardadoDifiere({ totalPresupuestado: 100, totalPagado: 0 }, calc(100, 150))).toBe(true);
    expect(saldoGuardadoDifiere(undefined, calc(100, 150))).toBe(false);
  });
});
