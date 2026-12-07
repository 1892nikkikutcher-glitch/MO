import { describe, expect, it } from "vitest";
import { esTratamientoPreventivo, mensajeRecordatorioSemestral, ultimaPrevencionDe } from "../ultimaPrevencion";
import type { NotaEvolucionAny } from "../notasEvolucion";

const HOY = "2026-12-07";

const nota = (over: { estado?: string; tipo?: string; nombre?: string; citaId?: string | null; creadoEn?: string }): NotaEvolucionAny =>
  ({
    id: "n1",
    version: 2,
    estado: over.estado ?? "firmada",
    encabezado: { patientId: "p1", citaId: over.citaId ?? null },
    detalleProcedimiento: { tipo: over.tipo ?? "limpieza", procedimientoNombre: over.nombre ?? "Limpieza dental" },
    creadoEn: over.creadoEn ?? "2026-03-10T16:00:00.000Z",
  }) as unknown as NotaEvolucionAny;

const cita = (id: string, fecha: string, estatus: string, tratamientos: string[]) =>
  ({ id, fecha, estatus, tratamientos }) as never;

describe("esTratamientoPreventivo", () => {
  it("reconoce limpieza, profilaxis, flúor y selladores", () => {
    for (const t of ["Limpieza dental / profilaxis", "Aplicación de flúor", "Selladores de fosetas", "Profilaxis"]) {
      expect(esTratamientoPreventivo(t)).toBe(true);
    }
  });
  it("no confunde otros tratamientos", () => {
    for (const t of ["Resina OD 16", "Endodoncia", "", undefined]) expect(esTratamientoPreventivo(t)).toBe(false);
  });
});

describe("ultimaPrevencionDe", () => {
  it("sin nada registrado devuelve null", () => {
    expect(ultimaPrevencionDe({ citas: [], notas: [], hoyISO: HOY })).toBeNull();
  });

  it("toma la fecha de la cita de la nota y no la del día en que se capturó", () => {
    const r = ultimaPrevencionDe({
      citas: [cita("c1", "2026-03-02", "Atendida", [])],
      notas: [nota({ citaId: "c1", creadoEn: "2026-03-10T16:00:00.000Z" })],
      hoyISO: HOY,
    });
    expect(r?.fecha).toBe("2026-03-02");
    expect(r?.origen).toBe("nota");
    expect(r?.meses).toBe(9);
    expect(r?.nivel).toBe("revisar");
  });

  it("ignora los borradores", () => {
    expect(ultimaPrevencionDe({ citas: [], notas: [nota({ estado: "borrador" })], hoyISO: HOY })).toBeNull();
  });

  it("una cita atendida con limpieza cuenta aunque no haya nota", () => {
    const r = ultimaPrevencionDe({ citas: [cita("c2", "2026-10-20", "Atendida", ["Limpieza dental"])], notas: [], hoyISO: HOY });
    expect(r?.origen).toBe("cita");
    expect(r?.nivel).toBe("reciente");
  });

  it("una cita agendada o cancelada no cuenta", () => {
    const citas = [cita("c3", "2026-11-01", "Cancelada", ["Limpieza dental"]), cita("c4", "2026-12-20", "Agendada", ["Limpieza dental"])];
    expect(ultimaPrevencionDe({ citas, notas: [], hoyISO: HOY })).toBeNull();
  });

  it("se queda con la más reciente de todas", () => {
    const r = ultimaPrevencionDe({
      citas: [cita("c5", "2026-09-01", "Atendida", ["Limpieza"])],
      notas: [nota({ creadoEn: "2025-01-10T12:00:00.000Z" })],
      hoyISO: HOY,
    });
    expect(r?.fecha).toBe("2026-09-01");
  });

  it("un año o más sin limpieza es urgente", () => {
    const r = ultimaPrevencionDe({ citas: [cita("c6", "2025-10-01", "Atendida", ["Profilaxis"])], notas: [], hoyISO: HOY });
    expect(r?.nivel).toBe("urgente");
  });
});

describe("mensajeRecordatorioSemestral", () => {
  it("explica la importancia, dice cuándo fue la última y ofrece apartar lugar", () => {
    const m = mensajeRecordatorioSemestral({ nombrePaciente: "Leslie Pérez", clinica: "Sonríe X Todos Dental Prime", ultima: { meses: 9, dias: 280 } });
    expect(m).toContain("Hola Leslie, te escribimos de Sonríe X Todos Dental Prime.");
    expect(m).toContain("Cada seis meses");
    expect(m).toContain("hace 9 meses");
    expect(m).toContain("apartemos");
    expect(m).not.toContain("acomod");
  });
  it("sin registro previo lo dice sin inventar una fecha", () => {
    const m = mensajeRecordatorioSemestral({ nombrePaciente: "Leslie", ultima: null });
    expect(m).toContain("Aún no tenemos una visita preventiva");
    expect(m).toContain("tu consultorio dental");
  });
});
