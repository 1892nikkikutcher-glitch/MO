import { describe, expect, it } from "vitest";
import { exigirConexion, mensajeSinConexion, SinConexionError, textoDeError } from "../exigirConexion";

describe("exigirConexion", () => {
  it("con conexión no hace nada", () => {
    expect(() => exigirConexion("importar", true)).not.toThrow();
  });

  it("sin conexión dice para qué se necesita internet", () => {
    expect(() => exigirConexion("importar", false)).toThrow(SinConexionError);
    expect(() => exigirConexion("importar", false)).toThrow("Necesitas internet para importar.");
  });

  it("la pantalla muestra ese mensaje y deja el suyo para otros errores", () => {
    expect(textoDeError(new SinConexionError("importar"), "No se pudo.")).toBe(mensajeSinConexion("importar"));
    expect(textoDeError(new Error("permission-denied"), "No se pudo.")).toBe("No se pudo.");
  });
});
