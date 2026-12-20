import { describe, expect, it } from "vitest";
import { generarFolioPresupuesto, mayorFolioNumerico, siguienteFolioReceta } from "../foliosEntreDispositivos";

describe("mayorFolioNumerico", () => {
  it("ignora lo que no es número y los vacíos", () => {
    expect(mayorFolioNumerico(["3", "12", "F-999999", "", null, undefined, "7a"])).toBe(12);
  });
  it("sin folios es 0", () => {
    expect(mayorFolioNumerico([])).toBe(0);
  });
});

describe("siguienteFolioReceta", () => {
  it("usa el contador cuando es lo más alto", () => {
    expect(siguienteFolioReceta({ contador: 10, folios: ["3", "9"], ultimoConsumido: 0 })).toBe(10);
  });

  it("un dispositivo con el contador atrasado no repite el folio que otro ya usó", () => {
    // Este dispositivo cree que sigue el 5, pero la bitácora ya trae hasta el 8.
    expect(siguienteFolioReceta({ contador: 5, folios: ["7", "8"], ultimoConsumido: 0 })).toBe(9);
  });

  it("dos folios seguidos en el mismo dispositivo antes de que el contador se actualice no se repiten", () => {
    const primero = siguienteFolioReceta({ contador: 5, folios: [], ultimoConsumido: 0 });
    const segundo = siguienteFolioReceta({ contador: 5, folios: [], ultimoConsumido: primero });
    expect(primero).toBe(5);
    expect(segundo).toBe(6);
  });

  it("contador inválido arranca en 1", () => {
    expect(siguienteFolioReceta({ contador: Number.NaN, folios: [], ultimoConsumido: 0 })).toBe(1);
    expect(siguienteFolioReceta({ contador: 0, folios: [], ultimoConsumido: 0 })).toBe(1);
  });
});

describe("generarFolioPresupuesto", () => {
  it("evita los folios ya usados", () => {
    const secuencia = [0, 0, 0.5]; // 1000, 1000, 5500
    let i = 0;
    const folio = generarFolioPresupuesto(new Set(["1000"]), () => secuencia[Math.min(i++, secuencia.length - 1)]);
    expect(folio).toBe("5500");
  });

  it("es de 4 cifras", () => {
    for (let i = 0; i < 200; i++) expect(generarFolioPresupuesto(new Set())).toMatch(/^[1-9]\d{3}$/);
  });

  it("si se agotaron los de 4 cifras pasa a 5", () => {
    const todos = new Set(Array.from({ length: 9000 }, (_, i) => String(1000 + i)));
    expect(generarFolioPresupuesto(todos)).toMatch(/^\d{5}$/);
  });

  it("con un millar de folios usados casi nunca repite", () => {
    const usados = new Set<string>();
    for (let i = 0; i < 1000; i++) usados.add(generarFolioPresupuesto(usados));
    expect(usados.size).toBe(1000);
  });
});
