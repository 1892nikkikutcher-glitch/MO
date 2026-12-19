import { describe, expect, it } from "vitest";
import { decidirServiceWorker, direccionSinParametro, type EntradaDecision } from "../modoSinConexion";

const base: EntradaDecision = { produccion: true, parametro: null, valorLocal: null, porDefecto: false, desactivadoPorBuild: false };

describe("decidirServiceWorker", () => {
  it("en desarrollo nunca hace nada (los archivos no llevan huella)", () => {
    expect(decidirServiceWorker({ ...base, produccion: false, parametro: "1", porDefecto: true })).toEqual({ accion: "nada", guardar: null });
  });

  it("sin parámetro, sin preferencia guardada y sin activación general: no registra", () => {
    expect(decidirServiceWorker(base)).toEqual({ accion: "nada", guardar: null });
  });

  it("?modo-sin-conexion=1 registra y recuerda la elección en el dispositivo", () => {
    expect(decidirServiceWorker({ ...base, parametro: "1" })).toEqual({ accion: "registrar", guardar: "1" });
  });

  it("?modo-sin-conexion=0 desregistra y recuerda la elección", () => {
    expect(decidirServiceWorker({ ...base, parametro: "0", valorLocal: "1" })).toEqual({ accion: "desregistrar", guardar: "0" });
  });

  it("una preferencia ya guardada se respeta en las siguientes visitas", () => {
    expect(decidirServiceWorker({ ...base, valorLocal: "1" })).toEqual({ accion: "registrar", guardar: null });
    expect(decidirServiceWorker({ ...base, valorLocal: "0", porDefecto: true })).toEqual({ accion: "desregistrar", guardar: null });
  });

  it("la activación general solo aplica a quien no eligió nada", () => {
    expect(decidirServiceWorker({ ...base, porDefecto: true })).toEqual({ accion: "registrar", guardar: null });
  });

  it("el interruptor de emergencia del build gana a todo y no toca la preferencia guardada", () => {
    expect(decidirServiceWorker({ ...base, desactivadoPorBuild: true, parametro: "1", valorLocal: "1", porDefecto: true })).toEqual({
      accion: "desregistrar",
      guardar: null,
    });
  });

  it("valores raros en el parámetro o en el almacenamiento se ignoran", () => {
    expect(decidirServiceWorker({ ...base, parametro: "si", valorLocal: "quizá" })).toEqual({ accion: "nada", guardar: null });
  });
});

describe("direccionSinParametro", () => {
  it("quita solo el parámetro y conserva ruta, otras consultas y ancla", () => {
    expect(direccionSinParametro("https://mo.test/?modo-sin-conexion=1&x=2#a")).toBe("/?x=2#a");
    expect(direccionSinParametro("https://mo.test/?modo-sin-conexion=1")).toBe("/");
  });
});
