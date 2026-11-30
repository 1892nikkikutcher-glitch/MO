import { describe, expect, it } from "vitest";
import { combinarPagosParaRecibo, dividirLineasEnDos, totalDeLineas } from "../pagoMixto";
import type { LineaPago, Pago } from "../patientData";

const linea = (id: string, monto: number, extra: Partial<LineaPago> = {}): LineaPago => ({ id, tratamientoId: `t-${id}`, folio: "F", label: `Trat ${id}`, monto, ...extra });
const pago = (id: string, forma: string, lineas: LineaPago[], extra: Partial<Pago> = {}): Pago => ({
  id,
  fecha: "27/11/2026",
  medico: "Dr. Enrique",
  formaPago: forma,
  lineas,
  total: totalDeLineas(lineas),
  facturar: false,
  firma: null,
  ...extra,
});

describe("dividir un cobro entre dos formas de pago", () => {
  it("el caso de Claudia: $2,500 → $2,000 con tarjeta y $500 en efectivo", () => {
    const { primera, segunda } = dividirLineasEnDos([linea("a", 2500)], 500);
    expect(totalDeLineas(primera)).toBe(2000);
    expect(totalDeLineas(segunda)).toBe(500);
    expect(segunda[0].tratamientoId).toBe("t-a");
    expect(segunda[0].id).not.toBe(primera[0].id);
  });

  it("si la segunda forma cubre justo la última línea, no parte nada", () => {
    const { primera, segunda } = dividirLineasEnDos([linea("a", 1000), linea("b", 500)], 500);
    expect(primera.map((l) => l.id)).toEqual(["a"]);
    expect(segunda.map((l) => l.id)).toEqual(["b"]);
  });

  it("reparte entre varias líneas y parte la que haga falta", () => {
    const { primera, segunda } = dividirLineasEnDos([linea("a", 1000), linea("b", 300), linea("c", 200)], 700);
    expect(totalDeLineas(primera)).toBe(800);
    expect(totalDeLineas(segunda)).toBe(700);
    expect(segunda.map((l) => [l.tratamientoId, l.monto])).toEqual([["t-a", 200], ["t-b", 300], ["t-c", 200]]);
    expect(primera.map((l) => [l.tratamientoId, l.monto])).toEqual([["t-a", 800]]);
  });

  it("un anticipo sin asignar conserva su marca al partirse", () => {
    const { primera, segunda } = dividirLineasEnDos([linea("x", 1000, { tratamientoId: null, sinAsignar: true })], 400);
    expect(primera[0].sinAsignar).toBe(true);
    expect(segunda[0].sinAsignar).toBe(true);
    expect(totalDeLineas(primera) + totalDeLineas(segunda)).toBe(1000);
  });

  it("con monto cero no cambia nada", () => {
    const lineas = [linea("a", 700)];
    expect(dividirLineasEnDos(lineas, 0)).toEqual({ primera: lineas, segunda: [] });
  });
});

describe("recibo de un cobro con dos formas de pago", () => {
  const { primera, segunda } = dividirLineasEnDos([linea("a", 2500)], 500);
  const tarjeta = pago("1", "Tarjeta de crédito", primera, { clavePago: "AUT-77" });
  const efectivo = pago("2", "Efectivo", segunda);

  it("junta el total y dice cómo se pagó", () => {
    const r = combinarPagosParaRecibo([tarjeta, efectivo]);
    expect(r.total).toBe(2500);
    expect(r.formaPago).toBe("Tarjeta de crédito $2,000 + Efectivo $500");
    expect(r.id).toBe("1");
    expect(r.clavePago).toBe("AUT-77");
  });

  it("vuelve a unir la línea partida en una sola", () => {
    const r = combinarPagosParaRecibo([tarjeta, efectivo]);
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0].monto).toBe(2500);
  });

  it("con un solo pago lo devuelve tal cual", () => {
    expect(combinarPagosParaRecibo([tarjeta])).toBe(tarjeta);
  });

  it("suma el saldo a favor aplicado", () => {
    const r = combinarPagosParaRecibo([{ ...tarjeta, saldoAFavorAplicado: 300 }, efectivo]);
    expect(r.saldoAFavorAplicado).toBe(300);
  });
});
