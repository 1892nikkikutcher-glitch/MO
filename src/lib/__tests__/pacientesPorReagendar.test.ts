import { describe, expect, it } from "vitest";
import { mensajeReagendarCita, pacientesPorReagendar } from "../pacientesPorReagendar";

const hoy = new Date(2026, 11, 6); // 6 dic 2026
const pacientes = [
  { id: "p1", name: "Ana López" },
  { id: "p2", name: "Beto Ruiz" },
  { id: "p3", name: "Carla Soto", fusionadoEnId: "p1" },
];
let n = 0;
const cita = (patientId: string, fecha: string, estatus: string, extra = {}) => ({
  id: `c${++n}`,
  patientId,
  fecha,
  horaInicio: "10:00",
  estatus,
  tratamientos: ["Limpieza"],
  ...extra,
});

describe("pacientesPorReagendar", () => {
  it("incluye a quien no asistió, canceló o reagendó y no tiene otra cita", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p1", "2026-12-01", "No Asistió"), cita("p2", "2026-11-20", "Cancelada")], hoy);
    expect(r.map((x) => x.paciente.id)).toEqual(["p1", "p2"]); // más reciente primero
    expect(r[0].diasDesde).toBe(5);
  });

  it("no incluye a quien ya tiene una cita por venir", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p1", "2026-12-01", "No Asistió"), cita("p1", "2026-12-10", "Agendada")], hoy);
    expect(r).toHaveLength(0);
  });

  it("no incluye a quien se atendió después", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p1", "2026-11-20", "No Asistió"), cita("p1", "2026-11-25", "Atendida")], hoy);
    expect(r).toHaveLength(0);
  });

  it("una cita pendiente de ayer no cuenta como próxima cita", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p1", "2026-12-01", "No Asistió"), cita("p1", "2026-12-05", "Agendada")], hoy);
    expect(r).toHaveLength(1);
  });

  it("ignora citas muy viejas, fichas fusionadas y citas sin paciente", () => {
    const r = pacientesPorReagendar(
      pacientes,
      [cita("p1", "2026-05-01", "No Asistió"), cita("p3", "2026-12-01", "No Asistió"), cita(null as never, "2026-12-01", "No Asistió")],
      hoy
    );
    expect(r).toHaveLength(0);
  });

  it("de varias citas sin atender toma la más reciente", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p1", "2026-11-01", "Cancelada"), cita("p1", "2026-12-02", "No Asistió")], hoy);
    expect(r).toHaveLength(1);
    expect(r[0].cita.estatus).toBe("No Asistió");
  });

  it("una cancelación de una fecha futura también se ofrece (días negativos)", () => {
    const r = pacientesPorReagendar(pacientes, [cita("p2", "2026-12-12", "Cancelada")], hoy);
    expect(r[0].diasDesde).toBe(-6);
  });
});

describe("mensajeReagendarCita", () => {
  it("saluda por el primer nombre y ofrece reagendar", () => {
    const t = mensajeReagendarCita({ nombrePaciente: "Ana López", clinica: "Clínica Sol", estatus: "No Asistió", fecha: "2026-12-01", tratamiento: "Limpieza" });
    expect(t).toContain("Hola Ana");
    expect(t).toContain("Clínica Sol");
    expect(t).toContain("martes 1 de diciembre");
    expect(t).toContain("no pudimos verte");
    expect(t).toContain("reagendarla");
  });

  it("con cancelación no dice que no se le pudo ver", () => {
    expect(mensajeReagendarCita({ nombrePaciente: "Ana", estatus: "Cancelada", fecha: "2026-12-01" })).toContain("quedó pendiente");
  });
});
