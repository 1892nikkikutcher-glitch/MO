import { describe, expect, it } from "vitest";
import {
  conCobradosAplicados,
  cobradosQueCambian,
  cuentaComoPresupuestado,
  esServicioRealizado,
  presupuestoCobrado,
  quitadoDelPresupuestado,
  type PresupuestoCreadoEntry,
} from "../presupuestosCreadosDetalle";
import { aceptarPropuesta, marcarAvance } from "../cuentaPaciente";
import type { LineItem, Pago, SavedBudget } from "../patientData";

const e = (id: string, total: number, fecha: string, cobrado?: boolean): PresupuestoCreadoEntry => ({
  id,
  patientId: "p",
  patientName: "Ana",
  folio: id.slice(-6),
  total,
  fecha,
  ...(cobrado === undefined ? {} : { cobrado }),
});

const item = (id: string, price: number): LineItem => ({ id, procedure: `Proc ${id}`, price, teeth: [], note: "" });
const presupuesto = (id: string, items: LineItem[]): SavedBudget => ({
  id,
  folio: id,
  fecha: "27/11/2026",
  medico: "Dra. López",
  tipoDePrecio: "Consultorio",
  especialidad: "Odontología General",
  diagnostico: "",
  items,
  total: items.reduce((s, i) => s + i.price, 0),
  estado: "pendiente",
  origen: "propuesta",
});
const pago = (lineas: { tratamientoId: string; monto: number }[]): Pago => ({
  id: "pg",
  fecha: "27/11/2026",
  medico: "Dra. López",
  formaPago: "Efectivo",
  lineas: lineas.map((l, i) => ({ id: `l${i}`, folio: null, label: "x", ...l })),
  total: lineas.reduce((s, l) => s + l.monto, 0),
  facturar: false,
  firma: null,
});
const aceptado = (p: SavedBudget) => aceptarPropuesta([p], p.id, { modalidad: "al_realizar", fechaISO: "2026-11-27" })[0];

describe("servicios cobrados que no son presupuestos", () => {
  it("se reconocen por su id", () => {
    expect(esServicioRealizado("serv-cita-1732900000000")).toBe(true);
    expect(esServicioRealizado("1732900000000")).toBe(false);
  });

  it("cuentan como presupuestado solo los que no son servicio ni están cobrados", () => {
    expect(cuentaComoPresupuestado(e("normal", 700, "2026-11-27"))).toBe(true);
    expect(cuentaComoPresupuestado(e("normal", 700, "2026-11-27", false))).toBe(true);
    expect(cuentaComoPresupuestado(e("normal", 700, "2026-11-27", true))).toBe(false);
    expect(cuentaComoPresupuestado(e("serv-a", 390, "2026-11-27"))).toBe(false);
  });

  it("separa cantidad y valor de lo que ya no cuenta, en todo el detalle o en un rango", () => {
    const entradas = [e("serv-a", 390, "2026-11-27"), e("serv-b", 580, "2026-11-25"), e("pagado", 700, "2026-11-27", true), e("abierto", 900, "2026-11-27")];
    expect(quitadoDelPresupuestado(entradas)).toEqual({ cantidad: 3, valor: 1670 });
    expect(quitadoDelPresupuestado(entradas, { desdeISO: "2026-11-27", hastaISO: "2026-11-27" })).toEqual({ cantidad: 2, valor: 1090 });
  });

  it("sin nada cobrado no resta nada", () => {
    expect(quitadoDelPresupuestado([e("normal", 700, "2026-11-27")])).toEqual({ cantidad: 0, valor: 0 });
  });
});

describe("presupuesto cobrado", () => {
  it("un presupuesto pagado por completo está cobrado", () => {
    const p = aceptado(presupuesto("b1", [item("a", 700)]));
    expect(presupuestoCobrado(p, [pago([{ tratamientoId: "a", monto: 700 }])])).toBe(true);
  });

  it("un pago parcial o sin pagos no lo cobra", () => {
    const p = aceptado(presupuesto("b1", [item("a", 700)]));
    expect(presupuestoCobrado(p, [pago([{ tratamientoId: "a", monto: 300 }])])).toBe(false);
    expect(presupuestoCobrado(p, [])).toBe(false);
  });

  it("un plan con un tratamiento pagado y otro sin pagar no está cobrado", () => {
    const p = aceptado(presupuesto("b1", [item("a", 700), item("b", 500)]));
    expect(presupuestoCobrado(p, [pago([{ tratamientoId: "a", monto: 700 }])])).toBe(false);
  });

  it("lo cancelado no impide que el resto cuente como cobrado", () => {
    let p = aceptado(presupuesto("b1", [item("a", 700), item("b", 500)]));
    p = marcarAvance([p], ["b"], "cancelado", "2026-11-27")[0];
    expect(presupuestoCobrado(p, [pago([{ tratamientoId: "a", monto: 700 }])])).toBe(true);
  });
});

describe("marca de cobrado en el detalle", () => {
  const p = aceptado(presupuesto("b1", [item("a", 700)]));
  const detalle = { porPresupuesto: { b1: e("b1", 700, "2026-11-27") } };

  it("detecta lo que cambia y lo aplica solo a entradas que existen", () => {
    const cambios = cobradosQueCambian(detalle.porPresupuesto, [p, presupuesto("otro", [item("z", 1)])], [pago([{ tratamientoId: "a", monto: 700 }])]);
    expect(cambios).toEqual({ b1: true });
    const nuevo = conCobradosAplicados(detalle, { ...cambios, fantasma: true });
    expect(nuevo.porPresupuesto.b1.cobrado).toBe(true);
    expect(nuevo.porPresupuesto.fantasma).toBeUndefined();
  });

  it("un presupuesto recién creado que aún no está en la copia del detalle y queda cobrado sí se reporta", () => {
    expect(cobradosQueCambian({}, [p], [pago([{ tratamientoId: "a", monto: 700 }])])).toEqual({ b1: true });
    expect(cobradosQueCambian({}, [p], [])).toEqual({});
  });

  it("si ya está marcado igual, no hay cambios que escribir", () => {
    const marcado = { b1: e("b1", 700, "2026-11-27", true) };
    expect(cobradosQueCambian(marcado, [p], [pago([{ tratamientoId: "a", monto: 700 }])])).toEqual({});
  });

  it("si el pago se borra, vuelve a contar como presupuestado", () => {
    const marcado = { b1: e("b1", 700, "2026-11-27", true) };
    expect(cobradosQueCambian(marcado, [p], [])).toEqual({ b1: false });
  });
});
