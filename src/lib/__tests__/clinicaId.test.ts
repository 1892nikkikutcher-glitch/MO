import { describe, expect, it } from "vitest";
import { esIdClinicaValido, generarIdClinica, rutaDatosClinica } from "../clinicaId";

describe("identificador de clínica", () => {
  it("es estable en forma, no se repite y nunca lleva guion bajo (las membresías se llaman clinicId_uid)", () => {
    const ids = new Set(Array.from({ length: 500 }, () => generarIdClinica()));
    expect(ids.size).toBe(500);
    for (const id of ids) {
      expect(id).toHaveLength(20);
      expect(esIdClinicaValido(id)).toBe(true);
    }
  });

  it("rechaza ids que romperían las reglas", () => {
    expect(esIdClinicaValido("a_b")).toBe(false);
    expect(esIdClinicaValido("a/b")).toBe(false);
    expect(esIdClinicaValido("")).toBe(false);
  });

  it("la ubicación de los datos es la misma para clínicas heredadas e independientes", () => {
    expect(rutaDatosClinica("uidFundador")).toBe("users/uidFundador");
    expect(rutaDatosClinica("k7Qm2Xp9Tn4Vb8Zc3Wd6")).toBe("users/k7Qm2Xp9Tn4Vb8Zc3Wd6");
    expect(rutaDatosClinica("x", "users/otraUbicacion")).toBe("users/otraUbicacion");
  });
});
