import { describe, expect, it } from "vitest";
import { validarHorarioGuia } from "../consultorioGuia";

const ok = { apertura: "09:00", comidaInicio: "14:00", comidaFin: "15:00", cierre: "19:00" };

describe("horario de «Configura tu consultorio»", () => {
  it("el horario de siempre es válido", () => {
    expect(validarHorarioGuia(ok)).toBeNull();
  });

  it("la comida es opcional, pero no puede quedar a medias", () => {
    expect(validarHorarioGuia({ ...ok, comidaInicio: "", comidaFin: "" })).toBeNull();
    expect(validarHorarioGuia({ ...ok, comidaFin: "" })).toMatch(/dos horas de la comida/);
  });

  it("exige apertura y cierre, en orden", () => {
    expect(validarHorarioGuia({ ...ok, apertura: "" })).toMatch(/apertura y la de cierre/);
    expect(validarHorarioGuia({ ...ok, apertura: "19:00", cierre: "09:00" })).toMatch(/antes del cierre/);
  });

  it("la comida va dentro del horario y en orden", () => {
    expect(validarHorarioGuia({ ...ok, comidaInicio: "15:00", comidaFin: "14:00" })).toMatch(/empezar antes de terminar/);
    expect(validarHorarioGuia({ ...ok, comidaInicio: "08:00", comidaFin: "09:30" })).toMatch(/dentro del horario/);
    expect(validarHorarioGuia({ ...ok, comidaInicio: "18:00", comidaFin: "20:00" })).toMatch(/dentro del horario/);
  });
});
