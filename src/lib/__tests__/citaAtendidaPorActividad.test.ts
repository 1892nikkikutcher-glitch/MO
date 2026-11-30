import { describe, expect, it } from "vitest";
import { citaQueSeAtiende, marcarCitaAtendidaPorActividad } from "../citaAtendidaPorActividad";
import type { CitaAgenda, CitaEstatus } from "../patientData";

const HOY = "2026-11-27";
const cita = (id: string, extra: Partial<CitaAgenda> = {}): CitaAgenda =>
  ({ id, folio: id, recursoId: "r1", patientId: "p1", paciente: "Ana", tratamientos: [], comentarios: "", fecha: HOY, horaInicio: "10:00", horaFin: "11:00", estatus: "Agendada", recurrenciaId: null, ...extra }) as CitaAgenda;
const estatusDe = (citas: CitaAgenda[], id: string) => citas.find((c) => c.id === id)?.estatus;

describe("cita atendida por un pago o una nota", () => {
  it.each<CitaEstatus>(["Agendada", "Confirmada", "En espera"])("una cita %s del día pasa a Atendida", (estatus) => {
    const r = marcarCitaAtendidaPorActividad([cita("c1", { estatus })], { patientId: "p1", fechaISO: HOY }, HOY);
    expect(estatusDe(r, "c1")).toBe("Atendida");
  });

  it.each<CitaEstatus>(["Cancelada", "Reagendada", "No Asistió", "Atendida"])("una cita %s no se toca", (estatus) => {
    const citas = [cita("c1", { estatus })];
    expect(marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY }, HOY)).toBe(citas);
  });

  it("solo la cita de ese paciente y de ese día", () => {
    const citas = [cita("otroPaciente", { patientId: "p2" }), cita("otroDia", { fecha: "2026-11-26" }), cita("manana", { fecha: "2026-11-28" })];
    expect(marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY }, HOY)).toBe(citas);
  });

  it("con dos citas el mismo día, marca la más temprana que siga vigente", () => {
    const citas = [cita("tarde", { horaInicio: "16:00" }), cita("temprano", { horaInicio: "09:00", estatus: "Cancelada" }), cita("media", { horaInicio: "12:00" })];
    const r = marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY }, HOY);
    expect(estatusDe(r, "media")).toBe("Atendida");
    expect(estatusDe(r, "tarde")).toBe("Agendada");
    expect(estatusDe(r, "temprano")).toBe("Cancelada");
  });

  it("una nota ligada a su cita marca esa cita aunque haya otra el mismo día", () => {
    const citas = [cita("a", { horaInicio: "09:00" }), cita("b", { horaInicio: "15:00" })];
    const r = marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY, citaId: "b" }, HOY);
    expect(estatusDe(r, "b")).toBe("Atendida");
    expect(estatusDe(r, "a")).toBe("Agendada");
  });

  it("una nota ligada a una cita de otro paciente no marca nada", () => {
    const citas = [cita("a", { patientId: "p2" })];
    expect(citaQueSeAtiende(citas, { patientId: "p1", fechaISO: HOY, citaId: "a" }, HOY)).toBeNull();
  });

  it("nunca marca una cita de un día posterior a hoy", () => {
    const citas = [cita("futura", { fecha: "2026-12-01" })];
    expect(marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: "2026-12-01" }, HOY)).toBe(citas);
    expect(marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY, citaId: "futura" }, HOY)).toBe(citas);
  });

  it("limpia el motivo de inasistencia que pudiera traer una cita que se atiende", () => {
    const citas = [cita("c1", { estatus: "En espera", razonNoAsistencia: "olvido" } as Partial<CitaAgenda>)];
    const r = marcarCitaAtendidaPorActividad(citas, { patientId: "p1", fechaISO: HOY }, HOY);
    expect(r[0]).not.toHaveProperty("razonNoAsistencia");
  });
});
