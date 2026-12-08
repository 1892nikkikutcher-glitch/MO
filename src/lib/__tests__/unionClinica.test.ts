import { describe, expect, it } from "vitest";
import {
  ALFABETO_CODIGO_UNION,
  codigoDeLaLiga,
  decidirSolicitudUnion,
  enlaceDeUnion,
  formatearCodigoUnion,
  generarCodigoUnion,
  normalizarCodigoUnion,
} from "../unionClinica";

describe("unionClinica", () => {
  it("genera 8 caracteres del alfabeto sin ambiguos", () => {
    const codigo = generarCodigoUnion();
    expect(codigo).toHaveLength(8);
    for (const c of codigo) expect(ALFABETO_CODIGO_UNION).toContain(c);
    expect(ALFABETO_CODIGO_UNION).not.toMatch(/[01OIL]/);
  });

  it("es determinista con los mismos bytes y distinto con otros", () => {
    const a = generarCodigoUnion(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(a).toBe(generarCodigoUnion(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7])));
    expect(a).not.toBe(generarCodigoUnion(new Uint8Array([7, 6, 5, 4, 3, 2, 1, 0])));
  });

  it("normaliza mayúsculas, guion y espacios", () => {
    expect(normalizarCodigoUnion("abcd-efgh")).toBe("ABCDEFGH");
    expect(normalizarCodigoUnion(" ab cd 23 45 ")).toBe("ABCD2345");
  });

  it("rechaza lo que no es un código", () => {
    expect(normalizarCodigoUnion("ABC")).toBeNull();
    expect(normalizarCodigoUnion("ABCDEFGHI")).toBeNull();
    expect(normalizarCodigoUnion("ABCD0EFG")).toBeNull(); // el 0 no existe en el alfabeto
    expect(normalizarCodigoUnion(null)).toBeNull();
    expect(normalizarCodigoUnion(12345678)).toBeNull();
  });

  it("formatea y arma la liga", () => {
    expect(formatearCodigoUnion("ABCDEFGH")).toBe("ABCD-EFGH");
    expect(enlaceDeUnion("https://mo.example/", "ABCDEFGH")).toBe("https://mo.example/?unirse=ABCDEFGH");
  });

  it("lee el código de la liga", () => {
    expect(codigoDeLaLiga("?unirse=abcd-efgh")).toBe("ABCDEFGH");
    expect(codigoDeLaLiga("?otro=1")).toBeNull();
    expect(codigoDeLaLiga("?unirse=xx")).toBeNull();
  });

  it("decide qué hacer según el registro existente", () => {
    expect(decidirSolicitudUnion(null)).toBe("crear");
    expect(decidirSolicitudUnion({ status: "active" })).toBe("ya_activo");
    expect(decidirSolicitudUnion({ status: "pendiente" })).toBe("ya_pendiente");
    expect(decidirSolicitudUnion({ status: "inactivo" })).toBe("reabrir");
  });
});
