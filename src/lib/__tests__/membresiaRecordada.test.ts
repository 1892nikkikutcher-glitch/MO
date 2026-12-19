import { describe, expect, it } from "vitest";
import type { MembresiaConClinica } from "../patientData";
import {
  claveMembresiasRecordadas,
  guardarMembresiasRecordadas,
  leerMembresiasRecordadas,
  lecturaDeMembresiasEsIncierta,
} from "../membresiaRecordada";

function almacenFalso(inicial: Record<string, string> = {}) {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k: string) => (k in datos ? datos[k] : null),
    setItem: (k: string, v: string) => void (datos[k] = v),
  };
}

const miembro = (extra: Partial<MembresiaConClinica> = {}): MembresiaConClinica => ({
  clinicId: "clinica-1",
  uid: "u1",
  nombre: "Ana",
  correo: "ana@mo.test",
  role: "admin",
  status: "active",
  nombreClinica: "Consultorio Ana",
  ...extra,
});

describe("membresía recordada", () => {
  it("guarda y vuelve a leer lo confirmado", () => {
    const a = almacenFalso();
    guardarMembresiasRecordadas(a, "u1", [miembro()]);
    expect(leerMembresiasRecordadas(a, "u1")).toEqual([miembro()]);
  });

  it("no guarda una lista vacía (no borra lo último que sí se confirmó)", () => {
    const a = almacenFalso();
    guardarMembresiasRecordadas(a, "u1", [miembro()]);
    guardarMembresiasRecordadas(a, "u1", []);
    expect(leerMembresiasRecordadas(a, "u1")).toHaveLength(1);
  });

  it("solo devuelve membresías de la sesión actual, aunque otra persona haya usado el dispositivo", () => {
    const a = almacenFalso();
    a.setItem(claveMembresiasRecordadas("u1"), JSON.stringify([miembro({ uid: "otra-persona" }), miembro()]));
    expect(leerMembresiasRecordadas(a, "u1")).toEqual([miembro()]);
  });

  it("descarta lo que no tiene la forma esperada o no está activo", () => {
    const a = almacenFalso();
    a.setItem(
      claveMembresiasRecordadas("u1"),
      JSON.stringify([null, "x", 3, { clinicId: "" }, miembro({ status: "removed" as never }), miembro({ role: "" as never }), miembro()])
    );
    expect(leerMembresiasRecordadas(a, "u1")).toEqual([miembro()]);
  });

  it("tolera JSON roto, valores que no son lista, almacenamiento ausente o que lanza errores", () => {
    expect(leerMembresiasRecordadas(almacenFalso({ [claveMembresiasRecordadas("u1")]: "{no es json" }), "u1")).toEqual([]);
    expect(leerMembresiasRecordadas(almacenFalso({ [claveMembresiasRecordadas("u1")]: '{"a":1}' }), "u1")).toEqual([]);
    expect(leerMembresiasRecordadas(null, "u1")).toEqual([]);
    expect(leerMembresiasRecordadas({ getItem: () => { throw new Error("bloqueado"); } }, "u1")).toEqual([]);
    expect(() => guardarMembresiasRecordadas({ setItem: () => { throw new Error("lleno"); } }, "u1", [miembro()])).not.toThrow();
  });
});

describe("lecturaDeMembresiasEsIncierta", () => {
  it("un error o una lectura vacía que vino de la caché NO prueban que la persona no tenga clínica", () => {
    expect(lecturaDeMembresiasEsIncierta({ huboError: true, vacia: true, desdeCache: false })).toBe(true);
    expect(lecturaDeMembresiasEsIncierta({ huboError: false, vacia: true, desdeCache: true })).toBe(true);
  });

  it("vacía y confirmada por el servidor sí es una respuesta real; con resultados nunca es incierta", () => {
    expect(lecturaDeMembresiasEsIncierta({ huboError: false, vacia: true, desdeCache: false })).toBe(false);
    expect(lecturaDeMembresiasEsIncierta({ huboError: false, vacia: false, desdeCache: true })).toBe(false);
    expect(lecturaDeMembresiasEsIncierta({ huboError: false, vacia: false, desdeCache: false })).toBe(false);
  });
});
