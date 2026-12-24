import { describe, expect, it } from "vitest";
import {
  listoParaTrabajarSinConexion,
  revisarDispositivo,
  textoDeDiagnostico,
  textoHace,
  type SenalesDelDispositivo,
} from "../estadoDispositivoPuro";

const AHORA = Date.parse("2026-12-24T18:00:00.000Z");
const HORA = 60 * 60 * 1000;

const listo: SenalesDelDispositivo = {
  soportaServiceWorker: true,
  modoEncendido: true,
  controlado: true,
  paginaGuardada: true,
  version: "abc",
  almacenamientoProtegido: true,
  instaladaComoApp: true,
  ultimaPrecarga: AHORA - HORA,
  usadoMB: 12,
  disponibleMB: 2000,
  enLinea: true,
  tareasSinEnviar: 0,
  escriturasPendientes: false,
};

const estado = (s: SenalesDelDispositivo, id: string) => revisarDispositivo(s, AHORA).find((r) => r.id === id)?.estado;

describe("revisarDispositivo", () => {
  it("con todo en orden, todo sale bien y el dispositivo está listo", () => {
    expect(listoParaTrabajarSinConexion(listo)).toBe(true);
    expect(revisarDispositivo(listo, AHORA).every((r) => r.estado === "bien")).toBe(true);
  });

  it("con el modo apagado solo dice que está apagado", () => {
    const s = { ...listo, modoEncendido: false };
    expect(listoParaTrabajarSinConexion(s)).toBe(false);
    expect(revisarDispositivo(s, AHORA).map((r) => [r.id, r.estado])).toEqual([["modo", "falta"]]);
  });

  it("sin la página guardada o sin control del service worker no está listo", () => {
    for (const s of [{ ...listo, paginaGuardada: false }, { ...listo, controlado: false }]) {
      expect(listoParaTrabajarSinConexion(s)).toBe(false);
      expect(estado(s, "aplicacion")).toBe("falta");
    }
  });

  it("lo recomendado avisa pero no impide estar listo", () => {
    const s = { ...listo, almacenamientoProtegido: false, instaladaComoApp: false, ultimaPrecarga: null };
    expect(listoParaTrabajarSinConexion(s)).toBe(true);
    expect(estado(s, "almacenamiento")).toBe("aviso");
    expect(estado(s, "instalada")).toBe("aviso");
    expect(estado(s, "expedientes")).toBe("aviso");
  });

  it("una precarga de hace más de un día se avisa", () => {
    expect(estado({ ...listo, ultimaPrecarga: AHORA - 30 * HORA }, "expedientes")).toBe("aviso");
  });

  it("avisa de lo que falta por enviar", () => {
    expect(estado({ ...listo, tareasSinEnviar: 2 }, "pendientes")).toBe("aviso");
    expect(estado({ ...listo, escriturasPendientes: true }, "pendientes")).toBe("aviso");
  });

  it("un navegador sin service worker se explica con un solo renglón", () => {
    const s = { ...listo, soportaServiceWorker: false };
    expect(listoParaTrabajarSinConexion(s)).toBe(false);
    expect(revisarDispositivo(s, AHORA).map((r) => r.id)).toEqual(["navegador"]);
  });
});

describe("textoDeDiagnostico", () => {
  it("resume las señales, con ? cuando no se sabe", () => {
    const t = textoDeDiagnostico({ ...listo, almacenamientoProtegido: null, version: null, ultimaPrecarga: null }, AHORA, "Agente");
    expect(t).toContain("Navegador: Agente");
    expect(t).toContain("Almacenamiento protegido: ?");
    expect(t).toContain("versión: ?");
    expect(t).toContain("Última precarga: nunca");
  });
});

describe("textoHace", () => {
  it("usa la unidad que se lee mejor", () => {
    expect(textoHace(AHORA - 10_000, AHORA)).toBe("hace unos segundos");
    expect(textoHace(AHORA - 5 * 60_000, AHORA)).toBe("hace 5 min");
    expect(textoHace(AHORA - 3 * HORA, AHORA)).toBe("hace 3 h");
    expect(textoHace(AHORA - 72 * HORA, AHORA)).toBe("hace 3 días");
  });
});
