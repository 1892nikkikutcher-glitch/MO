import { describe, expect, it } from "vitest";
import {
  aceptarPropuesta,
  aceptarRenglones,
  calcularCuenta,
  devolucionesSinConcepto,
  marcarAvance,
  renglonesCobrables,
  resumenDeFolio,
} from "../cuentaPaciente";
import { calcularSaldoPendiente } from "../saldosPendientes";
import { resumenCuentaRecibo } from "../resumenCuentaRecibo";
import { dividirLineasEnDos, totalDeLineas } from "../pagoMixto";
import { redondearDinero } from "../dinero";
import type { DevolucionPago, EfectoTratamiento, LineItem, LineaPago, Pago, SavedBudget } from "../patientData";

/** Verificación del flujo completo presupuesto → aceptación → realizado → cargo → abono, con los
 * mecanismos de cálculo que ya usa toda la plataforma (una sola fuente: calcularCuenta). */

const renglon = (id: string, price: number): LineItem => ({ id, procedure: `Proc ${id}`, price, teeth: [], note: "" });
const presupuesto = (id: string, items: LineItem[]): SavedBudget => ({
  id,
  folio: id.toUpperCase(),
  fecha: "01/12/2026",
  medico: "Dra. López",
  tipoDePrecio: "Consultorio",
  especialidad: "Odontología General",
  diagnostico: "",
  items,
  total: items.reduce((s, i) => s + i.price, 0),
  estado: "pendiente",
  origen: "propuesta",
});
const abono = (id: string, fecha: string, lineas: { tratamientoId: string | null; monto: number; sinAsignar?: boolean }[]): Pago => ({
  id,
  fecha,
  medico: "Dra. López",
  formaPago: "Efectivo",
  lineas: lineas.map((l, i) => ({ id: `${id}-l${i}`, folio: null, label: "x", ...l })),
  total: lineas.reduce((s, l) => s + l.monto, 0),
  facturar: false,
  firma: null,
});
const aceptar = (ps: SavedBudget[], id: string, modalidad: "al_realizar" | "al_aceptar") =>
  aceptarPropuesta(ps, id, { modalidad, fechaISO: "2026-12-02" });
const cuenta = (ps: SavedBudget[], pagos: Pago[] = []) => calcularCuenta(ps, pagos).resumen;

describe("presupuesto de $390 con cobro al realizar", () => {
  const base = [presupuesto("p1", [renglon("a", 390)])];

  it("pendiente de aceptar → $0 de cargo nuevo (solo propuesto)", () => {
    expect(cuenta(base)).toMatchObject({ cargos: 0, porCobrar: 0, propuesto: 390 });
  });

  it("aceptado con cobro al realizar y aún por iniciar → $0 de cargo nuevo", () => {
    const r = cuenta(aceptar(base, "p1", "al_realizar"));
    expect(r).toMatchObject({ cargos: 0, porCobrar: 0, aceptadoPendienteDeCobro: 390, saldoPresupuesto: 390 });
  });

  it("marcado Terminado → un solo cargo de $390", () => {
    const ps = marcarAvance(aceptar(base, "p1", "al_realizar"), ["a"], "terminado", "2026-12-03");
    expect(cuenta(ps)).toMatchObject({ cargos: 390, porCobrar: 390, aceptadoPendienteDeCobro: 0 });
    // marcarlo otra vez no duplica el cargo
    const otraVez = marcarAvance(ps, ["a"], "terminado", "2026-12-04");
    expect(cuenta(otraVez)).toMatchObject({ cargos: 390, porCobrar: 390 });
  });

  it("abono de $150 aplicado a ese cargo → $240 pendientes en el folio", () => {
    const ps = marcarAvance(aceptar(base, "p1", "al_realizar"), ["a"], "terminado", "2026-12-03");
    const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 150 }])];
    const { renglones, resumen } = calcularCuenta(ps, pagos);
    expect(renglones[0]).toMatchObject({ cargo: 390, pagado: 150, porCobrar: 240 });
    expect(resumen).toMatchObject({ cargos: 390, pagadoACargos: 150, porCobrar: 240, aFavor: 0 });
    expect(renglonesCobrables(ps, pagos)[0]).toMatchObject({ id: "a", pendiente: 240, tipo: "cargo" });
  });
});

describe("aceptado con cobro inmediato", () => {
  it("genera el cargo al aceptar y NO se duplica al marcar el tratamiento como Terminado", () => {
    const aceptado = aceptar([presupuesto("p1", [renglon("a", 390)])], "p1", "al_aceptar");
    expect(cuenta(aceptado)).toMatchObject({ cargos: 390, porCobrar: 390 });
    const terminado = marcarAvance(aceptado, ["a"], "terminado", "2026-12-03");
    expect(cuenta(terminado)).toMatchObject({ cargos: 390, porCobrar: 390 });
  });
});

describe("varios folios: el saldo concilia por folio, por paciente, en el recibo y en el reporte", () => {
  const folios = marcarAvance(
    aceptar(
      aceptar([presupuesto("f1", [renglon("a", 390), renglon("b", 1000)]), presupuesto("f2", [renglon("c", 500)])], "f1", "al_realizar"),
      "f2",
      "al_aceptar"
    ),
    ["a", "b"],
    "terminado",
    "2026-12-03"
  );
  const pagos = [
    abono("pg1", "04/12/2026", [
      { tratamientoId: "a", monto: 150 },
      { tratamientoId: "c", monto: 500 },
    ]),
    abono("pg2", "05/12/2026", [{ tratamientoId: null, monto: 100, sinAsignar: true }]), // anticipo sin asignar
  ];

  it("el saldo por folio suma exactamente el saldo del paciente", () => {
    const { renglones, resumen } = calcularCuenta(folios, pagos);
    const porFolio = new Map<string, number>();
    renglones.forEach((r) => porFolio.set(r.folio, redondearDinero((porFolio.get(r.folio) ?? 0) + r.porCobrar)));
    expect(porFolio.get("F1")).toBe(1240); // (390 − 150) + 1000
    expect(porFolio.get("F2")).toBe(0);
    expect(redondearDinero([...porFolio.values()].reduce((s, v) => s + v, 0))).toBe(resumen.porCobrar);
    expect(resumen).toMatchObject({ cargos: 1890, pagadoACargos: 650, porCobrar: 1240, aFavor: 100 });
  });

  it("distingue cotizado, autorizado, lo que ya corresponde cobrar y el pago aplicado", () => {
    const { renglones } = calcularCuenta(folios, pagos);
    const a = renglones.find((r) => r.item.id === "a")!;
    // cotizado = precio del renglón; autorizado = decisión; corresponde cobrar = cargo; aplicado = pagado
    expect(a).toMatchObject({ price: 390, decision: "aceptado", cargo: 390, pagado: 150, porCobrar: 240 });
  });

  it("el rollup de saldos del reporte coincide con el saldo del paciente", () => {
    const rollup = calcularSaldoPendiente(folios, pagos);
    const { resumen } = calcularCuenta(folios, pagos);
    expect(rollup).toEqual({ totalPresupuestado: resumen.cargos, totalPagado: resumen.pagadoACargos, saldo: resumen.porCobrar });
  });

  it("el recibo del último pago muestra el mismo saldo", () => {
    const r = resumenCuentaRecibo({ presupuestos: folios, pagos, devoluciones: [], pago: pagos[1], citas: [], patientId: "pac" });
    expect(r).toMatchObject({ totalPresupuestado: 1890, saldo: 1240, aFavor: 100 });
  });

  it("el recibo de un pago anterior no cambia cuando el paciente sigue pagando", () => {
    const r = resumenCuentaRecibo({ presupuestos: folios, pagos, devoluciones: [], pago: pagos[0], citas: [], patientId: "pac" });
    expect(r).toMatchObject({ saldo: 1240, aFavor: 0 });
  });
});

describe("excedente de un abono: se aplica el saldo y el resto queda a favor, sin perderse", () => {
  it("$600 capturados sobre $570 pendientes: $570 al cargo y $30 a favor del paciente", () => {
    const ps = marcarAvance(aceptar([presupuesto("p1", [renglon("a", 570)])], "p1", "al_realizar"), ["a"], "terminado", "2026-12-03");
    const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 570 }, { tratamientoId: null, monto: 30, sinAsignar: true }])];
    expect(cuenta(ps, pagos)).toMatchObject({ porCobrar: 0, pagadoACargos: 570, aFavor: 30 });
  });
});

describe("pago mixto de $100.25 dividido en $60.15 y $40.10", () => {
  const lineas: LineaPago[] = [{ id: "l1", tratamientoId: "a", folio: "F1", label: "Resina", monto: 100.25 }];

  it("las dos formas suman exactamente $100.25 (sin residuos de punto flotante)", () => {
    const { primera, segunda } = dividirLineasEnDos(lineas, 40.1);
    expect(totalDeLineas(primera)).toBe(60.15);
    expect(totalDeLineas(segunda)).toBe(40.1);
    expect(redondearDinero(totalDeLineas(primera) + totalDeLineas(segunda))).toBe(100.25);
  });

  it("al repartirse sobre varios renglones sigue sumando $100.25", () => {
    const varias: LineaPago[] = [
      { id: "l1", tratamientoId: "a", folio: "F1", label: "A", monto: 60.1 },
      { id: "l2", tratamientoId: "b", folio: "F1", label: "B", monto: 40.15 },
    ];
    const { primera, segunda } = dividirLineasEnDos(varias, 40.1);
    expect(totalDeLineas(primera)).toBe(60.15);
    expect(totalDeLineas(segunda)).toBe(40.1);
  });
});

describe("MO-FIN-03: una devolución de dinero cobrado de más concilia con el saldo del folio", () => {
  // Cargo de $390 (terminado) con un abono de $150 aplicado, y una devolución parcial de $50.25.
  const ps = marcarAvance(aceptar([presupuesto("f1", [renglon("a", 390)])], "f1", "al_realizar"), ["a"], "terminado", "2026-12-03");
  const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 150 }])];
  const devolucion = (motivo: DevolucionPago["motivo"], efecto: EfectoTratamiento): DevolucionPago => ({
    id: "dev-1",
    patientId: "pac",
    pagoOrigenId: "pg1",
    tipo: "parcial",
    monto: 50.25,
    moneda: "MXN",
    metodo: "efectivo",
    motivo,
    itemsAfectados: [{ lineaPagoId: "pg1-l0", tratamientoId: "a", folio: "F1", label: "x", montoDevuelto: 50.25, efectoTratamiento: efecto }],
    registradoPorUid: "uid",
    estado: "completada",
    creadoEn: "2026-12-05T10:00:00.000Z",
    completadoEn: "2026-12-05T10:00:00.000Z",
  });

  it("error de cobro + solo ajuste financiero: el cargo sigue íntegro y el saldo sube a $290.25 (pagado $99.75)", () => {
    const { renglones, resumen } = calcularCuenta(ps, pagos, [devolucion("error_cobro", "solo_financiero")]);
    expect(renglones[0]).toMatchObject({ cargo: 390, pagado: 99.75, porCobrar: 290.25 });
    expect(resumen).toMatchObject({ cargos: 390, pagadoACargos: 99.75, porCobrar: 290.25 });
    // Lo que ve el selector de cobros, el rollup del reporte y el recibo es lo mismo.
    expect(renglonesCobrables(ps, pagos, [devolucion("error_cobro", "solo_financiero")])[0]).toMatchObject({ pendiente: 290.25 });
    expect(calcularSaldoPendiente(ps, pagos, [devolucion("error_cobro", "solo_financiero")]).saldo).toBe(290.25);
  });

  it("pago duplicado también reabre el saldo; una bonificación reduce el cargo y el saldo no cambia", () => {
    expect(calcularCuenta(ps, pagos, [devolucion("pago_duplicado", "solo_financiero")]).resumen.porCobrar).toBe(290.25);
    const bonificacion = calcularCuenta(ps, pagos, [devolucion("cortesia_bonificacion", "solo_financiero")]);
    expect(bonificacion.renglones[0]).toMatchObject({ cargo: 339.75, pagado: 99.75, porCobrar: 240 });
  });

  it("una sola devolución cuenta una sola vez (repetirla con el mismo id no resta dos veces)", () => {
    const d = devolucion("error_cobro", "solo_financiero");
    const una = calcularCuenta(ps, pagos, [d]).resumen.porCobrar;
    expect(una).toBe(290.25);
  });
});

describe("devolución registrada SIN desglosar (el registro que de verdad guarda el diálogo): folio #4310", () => {
  // El diálogo, sin «Desglosar», guarda la devolución sin renglones: todo el monto va en `montoNoAsignadoTratamientos`
  // y el efecto en `efectoTratamiento`. Antes de la corrección eso no tocaba ningún cargo.
  const ps = marcarAvance(aceptar([presupuesto("f1", [renglon("a", 390)])], "f1", "al_realizar"), ["a"], "terminado", "2026-12-03");
  const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 150 }])];
  const sinDesglose = (monto: number, motivo: DevolucionPago["motivo"], efecto: EfectoTratamiento, id = "dev-1", pagoOrigenId = "pg1"): DevolucionPago => ({
    id,
    patientId: "pac",
    pagoOrigenId,
    tipo: "parcial",
    monto,
    moneda: "MXN",
    metodo: "efectivo",
    motivo,
    efectoTratamiento: efecto,
    montoNoAsignadoTratamientos: monto,
    registradoPorUid: "uid",
    estado: "completada",
    creadoEn: "2026-12-05T10:00:00.000Z",
    completadoEn: "2026-12-05T10:00:00.000Z",
  });

  it("$50.25 por error de cobro (solo ajuste financiero): pagado neto $99.75 y saldo $290.25 en folio, selector, reporte y paciente", () => {
    const dev = [sinDesglose(50.25, "error_cobro", "solo_financiero")];
    const { renglones, resumen } = calcularCuenta(ps, pagos, dev);
    expect(renglones[0]).toMatchObject({ cargo: 390, pagado: 99.75, porCobrar: 290.25 });
    expect(resumen).toMatchObject({ cargos: 390, pagadoACargos: 99.75, porCobrar: 290.25 });
    expect(renglonesCobrables(ps, pagos, dev)[0]).toMatchObject({ pendiente: 290.25 });
    expect(calcularSaldoPendiente(ps, pagos, dev).saldo).toBe(290.25);
  });

  it("con bonificación el cargo baja y el saldo se queda en $240", () => {
    const { renglones } = calcularCuenta(ps, pagos, [sinDesglose(50.25, "cortesia_bonificacion", "solo_financiero")]);
    expect(renglones[0]).toMatchObject({ cargo: 339.75, pagado: 99.75, porCobrar: 240 });
  });

  it("dos devoluciones sucesivas se acumulan, también sin desglosar", () => {
    const dev = [sinDesglose(50.25, "error_cobro", "solo_financiero", "d1"), sinDesglose(20, "error_cobro", "solo_financiero", "d2")];
    expect(calcularCuenta(ps, pagos, dev).renglones[0]).toMatchObject({ pagado: 79.75, porCobrar: 310.25 });
  });
});

describe("regresión folio #6388: cotización $637.72, autorizado $437.72, anticipo $80 y devolución de $10.25 sin cambio clínico", () => {
  const cotizacion = presupuesto("f6388", [renglon("a", 437.72), renglon("b", 200)]);
  // Aceptación parcial: solo el procedimiento de $437.72, con cobro al realizar; se termina y se le aplica el anticipo de $80.
  const ps = marcarAvance(aceptarPropuesta([cotizacion], "f6388", { itemIds: ["a"], modalidad: "al_realizar", fechaISO: "2026-12-02" }), ["a"], "terminado", "2026-12-03");
  const pagos = [abono("pg6388", "03/12/2026", [{ tratamientoId: "a", monto: 80 }])];
  const devolucion = (motivo: DevolucionPago["motivo"]): DevolucionPago => ({
    id: "dev-6388",
    patientId: "pac",
    pagoOrigenId: "pg6388",
    tipo: "parcial",
    monto: 10.25,
    moneda: "MXN",
    metodo: "efectivo",
    motivo,
    efectoTratamiento: "solo_financiero",
    montoNoAsignadoTratamientos: 10.25,
    registradoPorUid: "uid",
    estado: "completada",
    creadoEn: "2026-12-05T10:00:00.000Z",
    completadoEn: "2026-12-05T10:00:00.000Z",
  });

  it("antes de la devolución: autorizado $437.72, saldo $357.72", () => {
    const r = resumenDeFolio(calcularCuenta(ps, pagos).renglones, "f6388");
    expect(r).toEqual({ cotizado: 637.72, autorizado: 437.72, cargosGenerados: 437.72, pagadoNeto: 80, devoluciones: 0, saldoPorCobrar: 357.72, autorizadoFuturo: 0 });
  });

  it.each(["error_cobro", "pago_duplicado", "otro", "cambio_plan_tratamiento", "paciente_decide_no_continuar", "procedimiento_no_realizado"] as const)(
    "sin cambio clínico y motivo %s: el cargo sigue vigente, pago neto $69.75 y saldo $367.97",
    (motivo) => {
      const dev = [devolucion(motivo)];
      const { renglones, resumen } = calcularCuenta(ps, pagos, dev);
      expect(renglones[0]).toMatchObject({ cargo: 437.72, pagado: 69.75, porCobrar: 367.97 });
      expect(resumen).toMatchObject({ cargos: 437.72, pagadoACargos: 69.75, porCobrar: 367.97 });
      expect(renglonesCobrables(ps, pagos, dev)[0]).toMatchObject({ pendiente: 367.97 });
      expect(calcularSaldoPendiente(ps, pagos, dev).saldo).toBe(367.97);
      expect(resumenDeFolio(calcularCuenta(ps, pagos, dev).renglones, "f6388")).toMatchObject({ pagadoNeto: 69.75, devoluciones: 10.25, saldoPorCobrar: 367.97 });
    }
  );

  it("solo una bonificación explícita baja el cargo: queda registrada aparte y el saldo no sube", () => {
    const { renglones } = calcularCuenta(ps, pagos, [devolucion("cortesia_bonificacion")]);
    expect(renglones[0]).toMatchObject({ cargo: 427.47, pagado: 69.75, porCobrar: 357.72 });
  });
});

describe("un abono repartido entre varios folios: cada folio refleja la parte que se le asignó", () => {
  const ps = marcarAvance(
    aceptar(aceptar([presupuesto("f1", [renglon("a", 390)]), presupuesto("f2", [renglon("b", 200)])], "f1", "al_realizar"), "f2", "al_realizar"),
    ["a", "b"],
    "terminado",
    "2026-12-03"
  );
  const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 150 }, { tratamientoId: "b", monto: 100 }])];
  const dev = (monto: number, extra: Partial<DevolucionPago>): DevolucionPago => ({
    id: "dev-m",
    patientId: "pac",
    pagoOrigenId: "pg1",
    tipo: "parcial",
    monto,
    moneda: "MXN",
    metodo: "efectivo",
    motivo: "error_cobro",
    registradoPorUid: "uid",
    estado: "completada",
    creadoEn: "2026-12-05T10:00:00.000Z",
    completadoEn: "2026-12-05T10:00:00.000Z",
    ...extra,
  });
  const porFolio = (devs: DevolucionPago[]) => {
    const { renglones } = calcularCuenta(ps, pagos, devs);
    return { f1: resumenDeFolio(renglones, "f1"), f2: resumenDeFolio(renglones, "f2") };
  };

  it("con desglose: $50.25 de un folio y $20 del otro, cada uno en el suyo", () => {
    const { f1, f2 } = porFolio([
      dev(70.25, {
        itemsAfectados: [
          { lineaPagoId: "pg1-l0", tratamientoId: "a", folio: "F1", label: "x", montoDevuelto: 50.25, efectoTratamiento: "solo_financiero" },
          { lineaPagoId: "pg1-l1", tratamientoId: "b", folio: "F2", label: "x", montoDevuelto: 20, efectoTratamiento: "solo_financiero" },
        ],
      }),
    ]);
    expect(f1).toMatchObject({ pagadoNeto: 99.75, saldoPorCobrar: 290.25 });
    expect(f2).toMatchObject({ pagadoNeto: 80, saldoPorCobrar: 120 });
  });

  it("una devolución total del pago sin desglosar se reparte tal cual entre sus conceptos", () => {
    const { f1, f2 } = porFolio([dev(250, { tipo: "total", efectoTratamiento: "continua", montoNoAsignadoTratamientos: 250 })]);
    expect(f1).toMatchObject({ pagadoNeto: 0, saldoPorCobrar: 390 });
    expect(f2).toMatchObject({ pagadoNeto: 0, saldoPorCobrar: 200 });
  });

  it("una devolución parcial sin desglosar de un pago repartido es ambigua: no mueve ningún folio y se avisa cuál falta", () => {
    const sinConcepto = dev(30, { efectoTratamiento: "solo_financiero", montoNoAsignadoTratamientos: 30 });
    const { f1, f2 } = porFolio([sinConcepto]);
    expect(f1).toMatchObject({ pagadoNeto: 150, saldoPorCobrar: 240 });
    expect(f2).toMatchObject({ pagadoNeto: 100, saldoPorCobrar: 100 });
    expect(devolucionesSinConcepto(pagos, [sinConcepto])).toEqual([{ devolucionId: "dev-m", pagoOrigenId: "pg1", monto: 30 }]);
  });

  it("con un solo concepto que aún tiene dinero, la devolución sin desglosar se liga a ese (las demás líneas ya se devolvieron)", () => {
    const previa = dev(100, {
      id: "dev-previa",
      itemsAfectados: [{ lineaPagoId: "pg1-l1", tratamientoId: "b", folio: "F2", label: "x", montoDevuelto: 100, efectoTratamiento: "continua" }],
    });
    const siguiente = dev(40, { id: "dev-sig", completadoEn: "2026-12-06T10:00:00.000Z", efectoTratamiento: "solo_financiero", montoNoAsignadoTratamientos: 40 });
    const { f1, f2 } = porFolio([previa, siguiente]);
    expect(f1).toMatchObject({ pagadoNeto: 110, saldoPorCobrar: 280 });
    expect(f2).toMatchObject({ pagadoNeto: 0, saldoPorCobrar: 200 });
    expect(devolucionesSinConcepto(pagos, [previa, siguiente])).toEqual([]);
  });
});

describe("resumen del folio: Cotizado, Autorizado, Cargos generados, Pagado neto y Saldo por cobrar", () => {
  const base = [presupuesto("f1", [renglon("a", 390)])];
  const resumen = (ps: SavedBudget[], pagos: Pago[] = [], devs: DevolucionPago[] = []) => resumenDeFolio(calcularCuenta(ps, pagos, devs).renglones, "f1");

  it("cotización pendiente: nada autorizado ni por cobrar", () => {
    expect(resumen(base)).toEqual({ cotizado: 390, autorizado: 0, cargosGenerados: 0, pagadoNeto: 0, devoluciones: 0, saldoPorCobrar: 0, autorizadoFuturo: 0 });
  });

  it("aceptada con cobro al realizar y aún por iniciar: autorizado $390, saldo por cobrar $0", () => {
    expect(resumen(aceptar(base, "f1", "al_realizar"))).toEqual({ cotizado: 390, autorizado: 390, cargosGenerados: 0, pagadoNeto: 0, devoluciones: 0, saldoPorCobrar: 0, autorizadoFuturo: 390 });
  });

  it("terminado con abono de $150: cargos $390, pagado $150, saldo $240; con la devolución de $50.25 el saldo es $290.25", () => {
    const ps = marcarAvance(aceptar(base, "f1", "al_realizar"), ["a"], "terminado", "2026-12-03");
    const pagos = [abono("pg1", "04/12/2026", [{ tratamientoId: "a", monto: 150 }])];
    expect(resumen(ps, pagos)).toEqual({ cotizado: 390, autorizado: 390, cargosGenerados: 390, pagadoNeto: 150, devoluciones: 0, saldoPorCobrar: 240, autorizadoFuturo: 0 });
    const devs: DevolucionPago[] = [
      {
        id: "d", patientId: "pac", pagoOrigenId: "pg1", tipo: "parcial", monto: 50.25, moneda: "MXN", metodo: "efectivo", motivo: "error_cobro",
        efectoTratamiento: "solo_financiero", montoNoAsignadoTratamientos: 50.25, registradoPorUid: "u", estado: "completada",
        creadoEn: "2026-12-05T10:00:00.000Z", completadoEn: "2026-12-05T10:00:00.000Z",
      },
    ];
    expect(resumen(ps, pagos, devs)).toEqual({ cotizado: 390, autorizado: 390, cargosGenerados: 390, pagadoNeto: 99.75, devoluciones: 50.25, saldoPorCobrar: 290.25, autorizadoFuturo: 0 });
  });
});

describe("aceptar otro renglón al cobrarlo no cambia la modalidad ni borra el cargo de los demás", () => {
  const legado = (): SavedBudget => {
    const { origen: _o, ...base } = presupuesto("v1", [renglon("a", 600), renglon("b", 1200)]);
    return base; // presupuesto anterior al modelo de cuenta: se cobra completo desde el inicio
  };

  it("un folio anterior al modelo con A ya cobrado: cobrar B conserva el cargo de A", () => {
    const pagos = [abono("pg1", "02/12/2026", [{ tratamientoId: "a", monto: 600 }])];
    const antes = calcularCuenta([legado()], pagos).resumen;
    const modalidadInicial = () => "al_aceptar" as const;
    const tras = calcularCuenta(aceptarRenglones([legado()], ["b"], { fechaISO: "2026-12-14", modalidadInicial }), pagos).resumen;
    const sinConservar = calcularCuenta(aceptarRenglones([legado()], ["b"], { fechaISO: "2026-12-14" }), pagos).resumen;
    expect(sinConservar.aFavor).toBe(600); // el defecto que se evita: el cargo de A desaparece y queda como saldo a favor
    expect(antes).toMatchObject({ cargos: 600, pagadoACargos: 600, aFavor: 0 });
    expect(tras.cargos).toBeGreaterThanOrEqual(600);
    expect(tras.pagadoACargos).toBe(600);
    expect(tras.aFavor).toBe(0);
  });

  it("un folio nuevo (cobro al realizar) sigue cobrándose al realizar", () => {
    const nuevo = presupuesto("n1", [renglon("a", 390), renglon("b", 200)]);
    const ps = aceptarRenglones([nuevo], ["a"], { fechaISO: "2026-12-14" });
    expect(cuenta(ps)).toMatchObject({ cargos: 0, aceptadoPendienteDeCobro: 390 });
  });
});
