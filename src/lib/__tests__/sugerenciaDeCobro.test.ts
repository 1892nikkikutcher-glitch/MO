import { describe, expect, it } from "vitest";
import { renglonesPresupuestadosDeLaCita } from "../sugerenciaDeCobro";
import type { RenglonCobrable } from "../cuentaPaciente";

const r = (id: string, label: string, pendiente = 700, tipo: RenglonCobrable["tipo"] = "propuesta"): RenglonCobrable => ({
  id,
  presupuestoId: "p1",
  folio: "5778",
  label,
  price: pendiente,
  pendiente,
  tipo,
});

describe("cobrar desde la cita sin duplicar lo ya presupuestado", () => {
  it("el tratamiento de la cita ya está presupuestado: se cobra ese renglón", () => {
    const pendientes = [r("a", "Limpieza dental"), r("b", "Resina")];
    expect(renglonesPresupuestadosDeLaCita(pendientes, "Limpieza dental")?.map((x) => x.id)).toEqual(["a"]);
  });

  it("ignora mayúsculas, acentos y espacios", () => {
    expect(renglonesPresupuestadosDeLaCita([r("a", "Extracción simple")], "  extraccion   SIMPLE ")?.map((x) => x.id)).toEqual(["a"]);
  });

  it("varios tratamientos en la cita: los encuentra todos", () => {
    const pendientes = [r("a", "Limpieza dental"), r("b", "Resina")];
    expect(renglonesPresupuestadosDeLaCita(pendientes, "Limpieza dental, Resina")?.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("si alguno de los tratamientos no está presupuestado, no adivina (null)", () => {
    expect(renglonesPresupuestadosDeLaCita([r("a", "Limpieza dental")], "Limpieza dental, Blanqueamiento")).toBeNull();
  });

  it("sin nada presupuestado devuelve null", () => {
    expect(renglonesPresupuestadosDeLaCita([], "Limpieza dental")).toBeNull();
  });

  it("dos tratamientos iguales en la cita no usan el mismo renglón dos veces", () => {
    expect(renglonesPresupuestadosDeLaCita([r("a", "Resina")], "Resina, Resina")).toBeNull();
    expect(renglonesPresupuestadosDeLaCita([r("a", "Resina"), r("b", "Resina")], "Resina, Resina")?.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("no confunde un tratamiento con otro parecido", () => {
    expect(renglonesPresupuestadosDeLaCita([r("a", "Limpieza dental profunda")], "Limpieza dental")).toBeNull();
  });
});
