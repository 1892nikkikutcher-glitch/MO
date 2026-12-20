import { describe, expect, it } from "vitest";
import { detectarCobrosDuplicados, horaDeCreacionDePago } from "../cobrosDuplicados";
import type { Pago } from "../patientData";

const BASE = new Date("2026-12-18T16:00:00Z").getTime();

function pago(minuto: number, extra: Partial<Pago> = {}, idExtra = ""): Pago {
  return {
    id: `${BASE + minuto * 60_000}${idExtra}`,
    fecha: "18/12/2026",
    medico: "Dra. Pérez",
    formaPago: "Efectivo",
    lineas: [{ id: "l1", tratamientoId: "t1", folio: "1234", label: "Resina", monto: 500 }],
    total: 500,
    facturar: false,
    firma: null,
    ...extra,
  };
}

describe("horaDeCreacionDePago", () => {
  it("lee la hora del id", () => {
    expect(horaDeCreacionDePago(`${BASE}`)).toBe(BASE);
    expect(horaDeCreacionDePago(`${BASE}-3`)).toBe(BASE);
  });
  it("un id sin hora no se puede fechar", () => {
    expect(horaDeCreacionDePago("pago-abc")).toBeNull();
    expect(horaDeCreacionDePago("123")).toBeNull();
  });
});

describe("detectarCobrosDuplicados", () => {
  it("dos cobros iguales con minutos de diferencia se señalan", () => {
    const r = detectarCobrosDuplicados([pago(0), pago(2)]);
    expect(r).toHaveLength(1);
    expect(r[0].pagos).toHaveLength(2);
    expect(r[0].minutos).toBe(2);
  });

  it("el mismo cobro desde dos dispositivos al mismo segundo también", () => {
    expect(detectarCobrosDuplicados([pago(0), pago(0, {}, "-1")])).toHaveLength(1);
  });

  it("pasada la ventana ya no se marca", () => {
    expect(detectarCobrosDuplicados([pago(0), pago(40)])).toHaveLength(0);
  });

  it("distinto monto, forma de pago o fecha no se marca", () => {
    expect(detectarCobrosDuplicados([pago(0), pago(1, { total: 600 })])).toHaveLength(0);
    expect(detectarCobrosDuplicados([pago(0), pago(1, { formaPago: "Tarjeta" })])).toHaveLength(0);
    expect(detectarCobrosDuplicados([pago(0), pago(1, { fecha: "19/12/2026" })])).toHaveLength(0);
  });

  it("dos conceptos distintos del mismo precio no son duplicado", () => {
    const otro = pago(1, { lineas: [{ id: "l2", tratamientoId: "t2", folio: "1234", label: "Resina", monto: 500 }] });
    expect(detectarCobrosDuplicados([pago(0), otro])).toHaveLength(0);
  });

  it("un cobro dividido en dos formas de pago no se marca", () => {
    const efectivo = pago(0, { total: 300, lineas: [{ id: "l1", tratamientoId: "t1", folio: "1", label: "Resina", monto: 300 }] });
    const tarjeta = pago(0, { total: 200, formaPago: "Tarjeta", lineas: [{ id: "l2", tratamientoId: "t1", folio: "1", label: "Resina", monto: 200 }] }, "-1");
    expect(detectarCobrosDuplicados([efectivo, tarjeta])).toHaveLength(0);
  });

  it("sin tratamiento se comparan por el texto del concepto", () => {
    const sinTrat = (m: number, label: string) =>
      pago(m, { lineas: [{ id: "x", tratamientoId: null, folio: null, label, monto: 500 }] });
    expect(detectarCobrosDuplicados([sinTrat(0, "Consulta"), sinTrat(1, " consulta ")])).toHaveLength(1);
    expect(detectarCobrosDuplicados([sinTrat(0, "Consulta"), sinTrat(1, "Limpieza")])).toHaveLength(0);
  });

  it("ignora pagos en cero y ids sin hora", () => {
    expect(detectarCobrosDuplicados([pago(0, { total: 0 }), pago(1, { total: 0 })])).toHaveLength(0);
    expect(detectarCobrosDuplicados([pago(0, { id: "a" }), pago(1, { id: "b" })])).toHaveLength(0);
  });

  it("tres iguales son UN solo aviso con tres cobros", () => {
    const r = detectarCobrosDuplicados([pago(0), pago(1), pago(2)]);
    expect(r).toHaveLength(1);
    expect(r[0].pagos).toHaveLength(3);
    expect(r[0].minutos).toBe(2);
  });

  it("el cobro de en medio une a los de las puntas aunque estén fuera de la ventana entre sí", () => {
    const r = detectarCobrosDuplicados([pago(0), pago(10), pago(20)]);
    expect(r).toHaveLength(1);
    expect(r[0].pagos).toHaveLength(3);
  });

  it("dos conjuntos distintos dan dos avisos", () => {
    const otro = (m: number) => pago(m, { total: 700, lineas: [{ id: "z", tratamientoId: "t9", folio: "9", label: "Corona", monto: 700 }] });
    const r = detectarCobrosDuplicados([pago(0), pago(1), otro(2), otro(3)]);
    expect(r).toHaveLength(2);
  });
});
