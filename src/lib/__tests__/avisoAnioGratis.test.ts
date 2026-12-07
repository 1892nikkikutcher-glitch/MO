import { describe, expect, it } from "vitest";
import { armarCorreoAnioGratis, normalizarWhatsappMx, puedeRecibirAvisoAnioGratis } from "../avisoAnioGratis";

const base = { nombre: "Clínica <Sonrisa>", dias: 365, restantes: 280, enlace: "https://mo.test" };

describe("armarCorreoAnioGratis", () => {
  it("dice los días, los lugares que quedan y trae la liga", () => {
    const c = armarCorreoAnioGratis(base);
    expect(c.texto).toContain("365 días");
    expect(c.texto).toContain("quedan 280");
    expect(c.texto).toContain("https://mo.test");
    expect(c.html).toContain('href="https://mo.test"');
  });

  it("escapa el HTML del nombre", () => {
    expect(armarCorreoAnioGratis(base).html).toContain("Clínica &lt;Sonrisa&gt;");
  });

  it("sin lugares restantes no presume escasez", () => {
    expect(armarCorreoAnioGratis({ ...base, restantes: 0 }).texto).not.toContain("Solo hay lugar");
  });

  it("sin nombre saluda sin nombre", () => {
    expect(armarCorreoAnioGratis({ ...base, nombre: "  " }).texto.startsWith("Hola:")).toBe(true);
  });
});

describe("puedeRecibirAvisoAnioGratis", () => {
  const prueba = { planActivo: "prueba" as const, estadoSuscripcion: "prueba" as const };

  it("un consultorio en prueba que no ha reclamado el año puede recibir el aviso", () => {
    expect(puedeRecibirAvisoAnioGratis({}, prueba)).toBe(true);
    expect(puedeRecibirAvisoAnioGratis({ tipoCuenta: "consultorio" }, {})).toBe(true);
  });

  it("no se avisa a quien ya tiene el año, cortesía, cuenta suspendida, es clínica o ya paga", () => {
    expect(puedeRecibirAvisoAnioGratis({ anioGratisHasta: "2027-12-07" }, prueba)).toBe(false);
    expect(puedeRecibirAvisoAnioGratis({ cortesia: true }, prueba)).toBe(false);
    expect(puedeRecibirAvisoAnioGratis({ estadoCuenta: "suspendida" }, prueba)).toBe(false);
    expect(puedeRecibirAvisoAnioGratis({ tipoCuenta: "clinica" }, prueba)).toBe(false);
    expect(puedeRecibirAvisoAnioGratis({}, { planActivo: "consultorio", estadoSuscripcion: "activa" })).toBe(false);
    expect(puedeRecibirAvisoAnioGratis({}, { planActivo: "prueba", estadoSuscripcion: "activa" })).toBe(false);
  });
});

describe("normalizarWhatsappMx", () => {
  it("deja 10 dígitos con cualquier formato razonable", () => {
    expect(normalizarWhatsappMx("55 1234 5678")).toBe("5512345678");
    expect(normalizarWhatsappMx("(55) 1234-5678")).toBe("5512345678");
    expect(normalizarWhatsappMx("+52 55 1234 5678")).toBe("5512345678");
    expect(normalizarWhatsappMx("+52 1 55 1234 5678")).toBe("5512345678");
  });

  it("rechaza lo que no es un número de 10 dígitos", () => {
    for (const malo of ["", "12345", "0123456789", "551234567", "55123456789012", "abc", null, undefined, 5512345678]) {
      expect(normalizarWhatsappMx(malo)).toBe("");
    }
  });
});
