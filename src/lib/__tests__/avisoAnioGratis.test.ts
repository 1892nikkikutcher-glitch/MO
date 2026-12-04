import { describe, expect, it } from "vitest";
import { armarCorreoAnioGratis } from "../avisoAnioGratis";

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
