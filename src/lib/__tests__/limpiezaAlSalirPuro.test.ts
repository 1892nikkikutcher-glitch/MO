import { describe, expect, it } from "vitest";
import {
  claveMarcaPendientes,
  clavesPorBorrarAlSalir,
  decidirLimpieza,
  uidsConMarcaDePendientes,
} from "../limpiezaAlSalirPuro";

const base = { uid: "ana", escriturasPendientes: false, tareasSinEnviar: 0, clavesDeAlmacenamiento: [] as string[] };

describe("decidirLimpieza", () => {
  it("limpia cuando no queda nada por enviar", () => {
    expect(decidirLimpieza(base)).toEqual({ limpiar: true });
  });

  it("no limpia con escrituras de Firestore pendientes", () => {
    expect(decidirLimpieza({ ...base, escriturasPendientes: true })).toEqual({ limpiar: false, razon: "escrituras" });
  });

  it("no limpia con tareas pendientes en la cola", () => {
    expect(decidirLimpieza({ ...base, tareasSinEnviar: 2 })).toEqual({ limpiar: false, razon: "cola" });
  });

  it("no limpia si otra cuenta dejó cambios sin enviar en este dispositivo", () => {
    const r = decidirLimpieza({ ...base, clavesDeAlmacenamiento: [claveMarcaPendientes("beto")] });
    expect(r).toEqual({ limpiar: false, razon: "otra-cuenta" });
  });

  it("la marca de la propia cuenta no impide limpiar (ya se envió todo)", () => {
    expect(decidirLimpieza({ ...base, clavesDeAlmacenamiento: [claveMarcaPendientes("ana")] })).toEqual({ limpiar: true });
  });

  it("lo propio pendiente tiene prioridad sobre la marca de otra cuenta en la razón", () => {
    const r = decidirLimpieza({ ...base, escriturasPendientes: true, clavesDeAlmacenamiento: [claveMarcaPendientes("beto")] });
    expect(r).toEqual({ limpiar: false, razon: "escrituras" });
  });
});

describe("uidsConMarcaDePendientes", () => {
  it("encuentra solo las marcas y descarta claves vacías o ajenas", () => {
    expect(
      uidsConMarcaDePendientes([claveMarcaPendientes("a"), "mo:tema", claveMarcaPendientes("b"), "mo:pendientes-al-salir:"])
    ).toEqual(["a", "b"]);
  });
});

describe("clavesPorBorrarAlSalir", () => {
  const claves = [
    "mo_membresias_ana",
    "mo_membresias_beto",
    "mo_clinica_activa_ana",
    "mo_clinica_activa_beto",
    claveMarcaPendientes("ana"),
    claveMarcaPendientes("beto"),
    "mo:precarga:clinicaX",
    "mo:precarga:clinicaY",
    "mo:tema",
    "mo:lado-navegacion:ana",
    "mo:presupuesto-borrador:p1:nuevo",
  ];

  it("quita lo que identifica a la cuenta y las marcas de precarga", () => {
    expect(clavesPorBorrarAlSalir(claves, "ana").sort()).toEqual(
      ["mo_membresias_ana", "mo_clinica_activa_ana", claveMarcaPendientes("ana"), "mo:precarga:clinicaX", "mo:precarga:clinicaY"].sort()
    );
  });

  it("no toca lo de otra cuenta, las preferencias ni los borradores", () => {
    const quitadas = clavesPorBorrarAlSalir(claves, "ana");
    for (const intocable of ["mo_membresias_beto", "mo_clinica_activa_beto", claveMarcaPendientes("beto"), "mo:tema", "mo:lado-navegacion:ana", "mo:presupuesto-borrador:p1:nuevo"]) {
      expect(quitadas).not.toContain(intocable);
    }
  });
});
