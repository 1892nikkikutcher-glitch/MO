import { describe, expect, it } from "vitest";
import { CONFIG_TIPOS_HOJA_ALTA, TIPOS_HOJA_ALTA, declaracionHojaAlta } from "../hojaAltaEgreso";

const datos = { paciente: "Ana López", medico: "Dra. Ruiz", clinica: "Sonríe X Todos", firmante: "Ana López" };

describe("hoja de alta / egreso", () => {
  it("tiene los tres motivos y cada uno con título propio", () => {
    expect(TIPOS_HOJA_ALTA).toEqual(["conclusion", "voluntario", "abandono"]);
    const titulos = TIPOS_HOJA_ALTA.map((t) => CONFIG_TIPOS_HOJA_ALTA[t].titulo);
    expect(new Set(titulos).size).toBe(3);
  });

  it("la declaración nunca deja marcadores sin rellenar", () => {
    for (const tipo of TIPOS_HOJA_ALTA) {
      expect(declaracionHojaAlta(tipo, datos)).not.toContain("{{");
      expect(declaracionHojaAlta(tipo, { paciente: "" })).not.toContain("{{");
    }
  });

  it("nombra al paciente, al médico y a la clínica", () => {
    const texto = declaracionHojaAlta("conclusion", datos);
    expect(texto).toContain("Ana López");
    expect(texto).toContain("Dra. Ruiz en Sonríe X Todos");
  });

  it("sin clínica ni médico no deja huecos ni dobles espacios raros", () => {
    const texto = declaracionHojaAlta("voluntario", { paciente: "Ana López" });
    expect(texto).toContain("con el profesional que lo atiende,");
    expect(texto).not.toContain(" en ,");
    expect(texto).not.toContain("  ");
  });

  it("si firma un tutor, la declaración del egreso voluntario va en su nombre", () => {
    const texto = declaracionHojaAlta("voluntario", { ...datos, paciente: "Luis (8 años)", firmante: "María Pérez" });
    expect(texto.startsWith("Yo, María Pérez,")).toBe(true);
    expect(texto).toContain("tratamiento odontológico de Luis (8 años)");
  });

  it("el egreso voluntario informa riesgos y no renuncia a derechos del paciente", () => {
    const texto = declaracionHojaAlta("voluntario", datos);
    expect(texto).toContain("riesgos de suspenderlo");
    expect(texto).toContain("Esto no limita mis derechos como paciente");
  });

  it("el abandono no lleva firma del paciente y pide los intentos de localización", () => {
    const abandono = CONFIG_TIPOS_HOJA_ALTA.abandono;
    expect(abandono.firmaPaciente).toBe(false);
    expect(abandono.pideIntentosContacto).toBe(true);
    expect(CONFIG_TIPOS_HOJA_ALTA.conclusion.firmaPaciente).toBe(true);
    expect(CONFIG_TIPOS_HOJA_ALTA.voluntario.firmaPaciente).toBe(true);
  });

  it("la conclusión no pide lo pendiente; los otros dos sí", () => {
    expect(CONFIG_TIPOS_HOJA_ALTA.conclusion.pideTratamientoPendiente).toBe(false);
    expect(CONFIG_TIPOS_HOJA_ALTA.voluntario.pideTratamientoPendiente).toBe(true);
    expect(CONFIG_TIPOS_HOJA_ALTA.abandono.pideTratamientoPendiente).toBe(true);
  });
});
