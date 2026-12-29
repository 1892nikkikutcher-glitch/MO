import { describe, expect, it } from "vitest";
import { avisoPorCambioDeCita, destinatariosDeAviso, textoDeAviso, type MiembroParaAviso } from "@/lib/avisosPuro";
import type { CitaAgenda } from "@/lib/patientData";

const cita = (datos: Partial<CitaAgenda> = {}) =>
  ({ id: "c1", fecha: "2026-12-29", horaInicio: "09:00", paciente: "Brenda Ivonne Cruz", estatus: "Agendada", medicoId: "ruid_doc", recursoId: "ruid_doc", ...datos }) as CitaAgenda;
const hoy = "2026-12-29";

describe("avisoPorCambioDeCita", () => {
  it("avisa de cita nueva, cancelada y en espera", () => {
    expect(avisoPorCambioDeCita(undefined, cita(), hoy)).toBe("nueva");
    expect(avisoPorCambioDeCita(cita(), cita({ estatus: "Cancelada" }), hoy)).toBe("cancelada");
    expect(avisoPorCambioDeCita(cita(), cita({ estatus: "En espera" }), hoy)).toBe("espera");
  });

  it("no avisa de citas pasadas, de otros cambios ni de una espera que no es de hoy", () => {
    expect(avisoPorCambioDeCita(undefined, cita({ fecha: "2026-12-28" }), hoy)).toBeNull();
    expect(avisoPorCambioDeCita(cita(), cita({ horaInicio: "10:00" }), hoy)).toBeNull();
    expect(avisoPorCambioDeCita(cita({ fecha: "2026-12-30" }), cita({ fecha: "2026-12-30", estatus: "En espera" }), hoy)).toBeNull();
  });
});

describe("destinatariosDeAviso", () => {
  const miembros: MiembroParaAviso[] = [
    { uid: "jefa", nombre: "Ana", role: "admin", status: "active" },
    { uid: "doc", nombre: "Luis", role: "odontologo", status: "active" },
    { uid: "recep", nombre: "Rosa", role: "colaborador", status: "active" },
    { uid: "baja", nombre: "Ex", role: "colaborador", status: "inactivo" },
    { uid: "externo", nombre: "Eva", role: "especialista", status: "active" },
  ];
  const recursos = [
    { id: "ruid_doc", nombre: "Luis", tipo: "medico" as const },
    { id: "r1", nombre: "Ana", tipo: "medico" as const },
    { id: "r9", nombre: "Sin cuenta", tipo: "medico" as const },
  ];
  const para = (tipo: "nueva" | "espera", c: CitaAgenda, m = miembros) => [...destinatariosDeAviso(tipo, c, recursos, m)].sort();

  it("cita nueva: su médico y recepción; en espera: solo su médico", () => {
    expect(para("nueva", cita())).toEqual(["doc", "recep"]);
    expect(para("espera", cita())).toEqual(["doc"]);
  });

  it("empareja por nombre al médico dado de alta a mano y, si no tiene cuenta, avisa a la administración", () => {
    expect(para("espera", cita({ medicoId: "r1", recursoId: "r1" }))).toEqual(["jefa"]);
    expect(para("espera", cita({ medicoId: "r9", recursoId: "r9" }))).toEqual(["jefa"]);
  });

  it("respeta los calendarios que cada quien puede ver", () => {
    const limitada = miembros.map((m) => (m.uid === "recep" ? { ...m, recursosVisibles: ["r1"] } : m));
    expect(para("nueva", cita(), limitada)).toEqual(["doc"]);
  });
});

describe("textoDeAviso", () => {
  it("solo pone las iniciales del paciente", () => {
    const t = textoDeAviso("espera", cita());
    expect(t.titulo).toBe("Paciente en espera");
    expect(t.cuerpo).toContain("09:00 · B. I. C.");
    expect(t.cuerpo).not.toContain("Cruz");
  });
});
