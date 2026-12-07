import { describe, expect, it } from "vitest";
import {
  anioGratisVigente,
  aplicarDiasPorReferido,
  diasRestantesAnioGratis,
  enlaceDeReferido,
  generarCodigoReferido,
  lugaresRestantes,
  normalizarCodigoReferido,
  puedeAplicarReferido,
  sumarDias,
  tieneAccesoSinPagar,
} from "../anioGratis";
import { REFERIDOS } from "../planesConfig";
import { aplicaBeneficioDeLanzamiento, normalizarTipoCuenta } from "../anioGratis";

describe("beneficio de lanzamiento solo para consultorios", () => {
  it("solo acepta los dos tipos de cuenta y descarta cualquier otra cosa", () => {
    expect(normalizarTipoCuenta("consultorio")).toBe("consultorio");
    expect(normalizarTipoCuenta("clinica")).toBe("clinica");
    for (const raro of ["Clinica", "clínica", "", null, undefined, 3, {}]) {
      expect(normalizarTipoCuenta(raro)).toBeUndefined();
    }
  });

  it("una cuenta de clínica no lo recibe; consultorio y cuentas que nunca lo declararon, sí", () => {
    expect(aplicaBeneficioDeLanzamiento({ tipoCuenta: "clinica" })).toBe(false);
    expect(aplicaBeneficioDeLanzamiento({ tipoCuenta: "consultorio" })).toBe(true);
    expect(aplicaBeneficioDeLanzamiento({})).toBe(true);
    expect(aplicaBeneficioDeLanzamiento(null)).toBe(true);
  });
});

describe("año gratis vigente", () => {
  it("vale hasta el último día inclusive y vence al día siguiente", () => {
    expect(anioGratisVigente({ anioGratisHasta: "2027-12-04" }, "2027-12-04")).toBe(true);
    expect(anioGratisVigente({ anioGratisHasta: "2027-12-04" }, "2027-12-05")).toBe(false);
    expect(anioGratisVigente({ anioGratisHasta: "2027-12-04" }, "2026-12-04")).toBe(true);
  });

  it("sin fecha, o sin clínica, no hay año gratis", () => {
    expect(anioGratisVigente({}, "2026-12-04")).toBe(false);
    expect(anioGratisVigente(null, "2026-12-04")).toBe(false);
    expect(anioGratisVigente(undefined, "2026-12-04")).toBe(false);
  });

  it("cuenta los días que quedan, con el último día en 0", () => {
    expect(diasRestantesAnioGratis({ anioGratisHasta: "2026-12-14" }, "2026-12-04")).toBe(10);
    expect(diasRestantesAnioGratis({ anioGratisHasta: "2026-12-04" }, "2026-12-04")).toBe(0);
    expect(diasRestantesAnioGratis({ anioGratisHasta: "2026-12-01" }, "2026-12-04")).toBe(-3);
    expect(diasRestantesAnioGratis({}, "2026-12-04")).toBeNull();
  });

  it("365 días desde el 4 de diciembre de 2026 terminan el 4 de diciembre de 2027", () => {
    expect(sumarDias("2026-12-04", 365)).toBe("2027-12-04");
    expect(sumarDias("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("acceso sin pagar", () => {
  it("lo da la cortesía o el año gratis vigente", () => {
    expect(tieneAccesoSinPagar({ cortesia: true }, "2026-12-04")).toBe(true);
    expect(tieneAccesoSinPagar({ anioGratisHasta: "2027-01-01" }, "2026-12-04")).toBe(true);
    expect(tieneAccesoSinPagar({ anioGratisHasta: "2026-01-01" }, "2026-12-04")).toBe(false);
    expect(tieneAccesoSinPagar({}, "2026-12-04")).toBe(false);
    expect(tieneAccesoSinPagar(null, "2026-12-04")).toBe(false);
  });
});

describe("cupo", () => {
  it("nunca da lugares negativos", () => {
    expect(lugaresRestantes(300, 120)).toBe(180);
    expect(lugaresRestantes(300, 300)).toBe(0);
    expect(lugaresRestantes(300, 999)).toBe(0);
    expect(lugaresRestantes(300, -5)).toBe(300);
  });
});

describe("códigos de referido", () => {
  it("el código tiene 6 caracteres sin letras ni números que se confundan", () => {
    for (let i = 0; i < 200; i++) {
      const c = generarCodigoReferido();
      expect(c).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/);
    }
  });

  it("es determinista con el mismo azar", () => {
    expect(generarCodigoReferido(() => 0)).toBe("AAAAAA");
  });

  it("normaliza lo que escribe la gente: mayúsculas, sin espacios ni guiones, y nunca truena", () => {
    expect(normalizarCodigoReferido(" ab-c 234 ")).toBe("ABC234");
    expect(normalizarCodigoReferido(undefined)).toBe("");
    expect(normalizarCodigoReferido(123)).toBe("");
    expect(normalizarCodigoReferido("x".repeat(40))).toHaveLength(12);
  });

  it("el enlace lleva solo el origen y el código", () => {
    expect(enlaceDeReferido("https://mo-ten-lime.vercel.app/pacientes?x=1", "AB23CD")).toBe("https://mo-ten-lime.vercel.app/?ref=AB23CD");
  });
});

describe("aplicar un código solo en una clínica nueva", () => {
  it("dentro de la ventana sí; pasada la ventana no", () => {
    expect(puedeAplicarReferido({ creadoEl: "2026-12-04" }, "2026-12-04")).toBe(true);
    expect(puedeAplicarReferido({ creadoEl: "2026-12-04" }, "2026-12-11")).toBe(true);
    expect(puedeAplicarReferido({ creadoEl: "2026-12-04" }, "2026-12-12")).toBe(false);
  });

  it("no se aplica dos veces ni a una clínica sin fecha de registro", () => {
    expect(puedeAplicarReferido({ creadoEl: "2026-12-04", referidoPor: "otra" }, "2026-12-04")).toBe(false);
    expect(puedeAplicarReferido({}, "2026-12-04")).toBe(false);
    expect(puedeAplicarReferido(null, "2026-12-04")).toBe(false);
  });
});

describe("días ganados por referidos", () => {
  it("se suman al final del año gratis que ya tiene", () => {
    const r = aplicarDiasPorReferido({ anioGratisHasta: "2027-12-04" }, 30, "2026-12-04");
    expect(r.anioGratisHasta).toBe("2028-01-03");
    expect(r.diasGanadosReferidos).toBe(30);
    expect(r.diasAplicados).toBe(30);
  });

  it("si no tenía beneficio o ya venció, cuentan desde hoy", () => {
    expect(aplicarDiasPorReferido({}, 30, "2026-12-04").anioGratisHasta).toBe("2027-01-03");
    expect(aplicarDiasPorReferido({ anioGratisHasta: "2026-01-01" }, 30, "2026-12-04").anioGratisHasta).toBe("2027-01-03");
  });

  it("respeta el tope de días por referidos", () => {
    const casiTope = { anioGratisHasta: "2027-12-04", diasGanadosReferidos: REFERIDOS.topeDiasPorReferidos - 10 };
    const r = aplicarDiasPorReferido(casiTope, 30, "2026-12-04");
    expect(r.diasAplicados).toBe(10);
    expect(r.diasGanadosReferidos).toBe(REFERIDOS.topeDiasPorReferidos);
    expect(r.anioGratisHasta).toBe("2027-12-14");

    const enTope = aplicarDiasPorReferido({ anioGratisHasta: "2027-12-04", diasGanadosReferidos: REFERIDOS.topeDiasPorReferidos }, 30, "2026-12-04");
    expect(enTope.diasAplicados).toBe(0);
    expect(enTope.anioGratisHasta).toBe("2027-12-04");
  });
});
