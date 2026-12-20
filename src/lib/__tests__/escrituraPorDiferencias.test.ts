import { describe, expect, it } from "vitest";
import { cambiosDeCampos, cargaDeDocumentoConfig, paresDeActualizacion, sonIguales } from "../escrituraPorDiferencias";

const BAJA = { __baja: true };
const baja = () => BAJA;
const MAPAS = { saldosPendientes: "porPaciente", laboratoriosPendientes: "porOrden" };

describe("cambiosDeCampos", () => {
  it("solo trae los campos que cambiaron", () => {
    const antes = { id: "c1", estatus: "Pendiente", nota: "hola", hora: "10:00" };
    const despues = { id: "c1", estatus: "Confirmada", nota: "hola", hora: "10:00" };
    expect(cambiosDeCampos(antes, despues)).toEqual({ poner: { estatus: "Confirmada" }, quitar: [] });
  });

  it("detecta campos nuevos y campos quitados", () => {
    const r = cambiosDeCampos({ a: 1, b: 2 }, { a: 1, c: 3 });
    expect(r.poner).toEqual({ c: 3 });
    expect(r.quitar).toEqual(["b"]);
  });

  it("compara por contenido: un arreglo igual no es un cambio", () => {
    expect(cambiosDeCampos({ items: [{ a: 1 }] }, { items: [{ a: 1 }] })).toEqual({ poner: {}, quitar: [] });
    expect(cambiosDeCampos({ items: [{ a: 1 }] }, { items: [{ a: 2 }] }).poner).toEqual({ items: [{ a: 2 }] });
  });

  it("undefined es lo mismo que ausente (Firestore no guarda undefined)", () => {
    expect(cambiosDeCampos({ a: 1 }, { a: 1, b: undefined })).toEqual({ poner: {}, quitar: [] });
    expect(cambiosDeCampos({ a: 1, b: undefined }, { a: 1 })).toEqual({ poner: {}, quitar: [] });
    expect(cambiosDeCampos({ a: 1, b: 5 }, { a: 1, b: undefined }).quitar).toEqual(["b"]);
  });

  it("no pierde un cero ni un false", () => {
    expect(cambiosDeCampos({ a: 5, b: true }, { a: 0, b: false }).poner).toEqual({ a: 0, b: false });
  });
});

describe("sonIguales", () => {
  it("null y undefined cuentan igual", () => {
    expect(sonIguales(undefined, null)).toBe(true);
    expect(sonIguales(0, null)).toBe(false);
  });
});

describe("paresDeActualizacion", () => {
  it("dos dispositivos que cambian campos distintos no se pisan", () => {
    // Estado que ambos tenían al abrir la cita.
    const inicial = { id: "c1", estatus: "Pendiente", nota: "", hora: "10:00" };
    // El celular de recepción confirma; la computadora edita la nota.
    const delCelular = paresDeActualizacion(inicial, { ...inicial, estatus: "Confirmada" }, baja);
    const delaCompu = paresDeActualizacion(inicial, { ...inicial, nota: "Llega tarde" }, baja);
    expect(delCelular).toEqual([["estatus", "Confirmada"]]);
    expect(delaCompu).toEqual([["nota", "Llega tarde"]]);
    // Ninguno manda el campo del otro.
    expect(delCelular.map(([k]) => k)).not.toContain("nota");
    expect(delaCompu.map(([k]) => k)).not.toContain("estatus");
  });

  it("un campo quitado se manda como baja", () => {
    expect(paresDeActualizacion({ a: 1, b: 2 }, { a: 1 }, baja)).toEqual([["b", BAJA]]);
  });

  it("sin cambios no hay nada que mandar", () => {
    expect(paresDeActualizacion({ a: 1 }, { a: 1 }, baja)).toEqual([]);
  });

  it("un campo con punto en el nombre se manda tal cual", () => {
    expect(paresDeActualizacion({}, { "a.b": 1 }, baja)).toEqual([["a.b", 1]]);
  });
});

describe("cargaDeDocumentoConfig", () => {
  it("un documento normal manda solo los campos que cambiaron", () => {
    const antes = { nombre: "A", telefono: "1", logo: "x" };
    const carga = cargaDeDocumentoConfig("perfilDoctor", antes, { ...antes, telefono: "2" }, MAPAS, baja);
    expect(carga).toEqual({ telefono: "2" });
  });

  it("sin cambios devuelve null", () => {
    expect(cargaDeDocumentoConfig("perfilDoctor", { a: 1 }, { a: 1 }, MAPAS, baja)).toBeNull();
  });

  it("en un mapa de saldos solo manda la entrada del paciente que cambió, no las de los demás", () => {
    const viejo = { patientId: "p1", totalPagado: 0, totalPresupuestado: 500 };
    const otro = { patientId: "p2", totalPagado: 100, totalPresupuestado: 900 };
    const antes = { porPaciente: { p1: viejo, p2: otro } };
    // Este dispositivo tenía p2 con una cifra de hace rato y solo cobró a p1.
    const despues = { porPaciente: { p1: { ...viejo, totalPagado: 200 }, p2: otro } };
    const carga = cargaDeDocumentoConfig("saldosPendientes", antes, despues, MAPAS, baja);
    expect(carga).toEqual({ porPaciente: { p1: { ...viejo, totalPagado: 200 } } });
    expect(Object.keys((carga as { porPaciente: object }).porPaciente)).toEqual(["p1"]);
  });

  it("el paciente que liquida su saldo se manda como baja (merge nunca borra por omisión)", () => {
    const antes = { porPaciente: { p1: { patientId: "p1" }, p2: { patientId: "p2" } } };
    const despues = { porPaciente: { p2: { patientId: "p2" } } };
    expect(cargaDeDocumentoConfig("saldosPendientes", antes, despues, MAPAS, baja)).toEqual({ porPaciente: { p1: BAJA } });
  });

  it("alta, cambio y baja en la misma escritura", () => {
    const antes = { porOrden: { o1: { n: 1 }, o2: { n: 2 } } };
    const despues = { porOrden: { o1: { n: 9 }, o3: { n: 3 } } };
    expect(cargaDeDocumentoConfig("laboratoriosPendientes", antes, despues, MAPAS, baja)).toEqual({
      porOrden: { o1: { n: 9 }, o3: { n: 3 }, o2: BAJA },
    });
  });

  it("un mapa sin cambios no genera escritura", () => {
    const doc = { porPaciente: { p1: { a: 1 } } };
    expect(cargaDeDocumentoConfig("saldosPendientes", doc, { porPaciente: { p1: { a: 1 } } }, MAPAS, baja)).toBeNull();
  });

  it("una entrada que antes no existía (documento recién creado) se manda completa", () => {
    const carga = cargaDeDocumentoConfig("saldosPendientes", { porPaciente: {} }, { porPaciente: { p1: { a: 1 } } }, MAPAS, baja);
    expect(carga).toEqual({ porPaciente: { p1: { a: 1 } } });
  });

  it("los demás campos de un documento de mapa también viajan si cambian", () => {
    const carga = cargaDeDocumentoConfig("saldosPendientes", { porPaciente: {}, version: 1 }, { porPaciente: {}, version: 2 }, MAPAS, baja);
    expect(carga).toEqual({ version: 2 });
  });
});
