import { describe, expect, it } from "vitest";
import { esCortesia, renglonSinPrecio, validarDescuentoPct, validarRenglonesPresupuesto } from "../presupuestoRenglones";
import type { LineItem } from "../patientData";

describe("validarDescuentoPct (MO-FIN-04)", () => {
  it("vacío = 0 % y los valores de 0 a 100 son válidos, con centavos incluidos", () => {
    expect(validarDescuentoPct("")).toEqual({ ok: true, valor: 0 });
    expect(validarDescuentoPct("10")).toEqual({ ok: true, valor: 10 });
    expect(validarDescuentoPct("12.5")).toEqual({ ok: true, valor: 12.5 });
    expect(validarDescuentoPct("100")).toEqual({ ok: true, valor: 100 });
  });

  it("101 % y −5 % son errores, no se corrigen a escondidas", () => {
    const alto = validarDescuentoPct("101");
    const bajo = validarDescuentoPct("-5");
    expect(alto.ok).toBe(false);
    expect(bajo.ok).toBe(false);
    if (!alto.ok) expect(alto.mensaje).toMatch(/100 %/);
    if (!bajo.ok) expect(bajo.mensaje).toMatch(/negativo/);
  });

  it("texto no numérico es error", () => {
    expect(validarDescuentoPct("abc").ok).toBe(false);
  });
});

function renglon(over: Partial<LineItem> = {}): LineItem {
  return { id: "r1", procedure: "Limpieza dental / profilaxis", price: 0, teeth: [], note: "", ...over };
}

describe("precio sin configurar vs. cortesía autorizada", () => {
  it("un renglón en $0 sin marca es «falta precio»", () => {
    const r = renglon({ precioUnitario: 0, cantidad: 1, descuentoPct: 0 });
    expect(esCortesia(r)).toBe(false);
    expect(renglonSinPrecio(r)).toBe(true);
  });

  it("la cortesía marcada a propósito pasa", () => {
    expect(renglonSinPrecio(renglon({ cortesia: true, descuentoPct: 100, precioUnitario: 0 }))).toBe(false);
  });

  it("un descuento del 100 % sobre un precio real es cortesía", () => {
    expect(esCortesia(renglon({ precioUnitario: 450, descuentoPct: 100 }))).toBe(true);
  });

  it("un descuento del 100 % sobre un precio de $0 NO es cortesía: nunca hubo precio", () => {
    expect(esCortesia(renglon({ precioUnitario: 0, descuentoPct: 100 }))).toBe(false);
    expect(renglonSinPrecio(renglon({ precioUnitario: 0, descuentoPct: 100 }))).toBe(true);
  });

  it("presupuestos guardados antes del desglose (sin precioUnitario) conservan su cortesía por descuento", () => {
    expect(esCortesia(renglon({ descuentoPct: 100 }))).toBe(true);
  });

  it("un renglón con precio nunca es «falta precio»", () => {
    expect(renglonSinPrecio(renglon({ price: 390 }))).toBe(false);
  });
});

describe("validarRenglonesPresupuesto (guardar, imprimir y enviar comparten esta regla)", () => {
  it("sin renglones no pasa", () => {
    expect(validarRenglonesPresupuesto([])).toMatchObject({ ok: false });
  });

  it("nombra el renglón al que le falta el precio", () => {
    const r = validarRenglonesPresupuesto([renglon({ id: "a", price: 390, procedure: "Resina" }), renglon({ id: "b", precioUnitario: 0 })]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.mensaje).toContain("Limpieza dental / profilaxis");
      expect(r.renglonesSinPrecio.map((i) => i.id)).toEqual(["b"]);
    }
  });

  it("una cortesía autorizada junto a renglones con precio sí pasa", () => {
    expect(validarRenglonesPresupuesto([renglon({ id: "a", price: 390 }), renglon({ id: "b", cortesia: true, descuentoPct: 100 })])).toEqual({ ok: true });
  });
});
