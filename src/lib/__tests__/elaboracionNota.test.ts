import { describe, expect, it } from "vitest";
import {
  elaboracionDeNota,
  fechaFirmaNota,
  firmanteParaGuardar,
  notaEvolucionV2Inicial,
  textoElaboracionNota,
  type NotaEvolucionV2,
} from "../notasEvolucion";
import { resumenDeNota } from "../generarExpedientePdf";
import type { Recurso } from "../patientData";

const encabezado = { patientId: "p1", pacienteNombreSnapshot: "Ana López", medico: "Dra. Ana Ruiz", organosDentales: [] as number[] };

function notaFirmada(extra: Partial<NotaEvolucionV2> = {}): NotaEvolucionV2 {
  return {
    ...notaEvolucionV2Inicial(encabezado, "rapido", "uid1"),
    estado: "firmada",
    firmadoPorUid: "uid1",
    actualizadoEn: "2026-12-05T16:32:00.000Z",
    narrativa: { texto: "Profilaxis dental.", editadaManualmente: false },
    ...extra,
  };
}

const medicos = [
  { id: "m1", nombre: "Dra. Ana Ruiz", tipo: "medico", cedulaProfesional: "7654321", especialidad: "Ortodoncia" },
] as unknown as Recurso[];

describe("firmanteParaGuardar", () => {
  it("guarda nombre, cédula y especialidad, y omite lo que está vacío (Firestore no acepta undefined)", () => {
    expect(firmanteParaGuardar("  Dra. Ana Ruiz ", { cedulaProfesional: " 1234567 ", especialidad: "" })).toEqual({
      nombre: "Dra. Ana Ruiz",
      cedulaProfesional: "1234567",
    });
    expect(firmanteParaGuardar("Dr. Luis", {})).toEqual({ nombre: "Dr. Luis" });
  });

  it("sin médico lo dice, en vez de dejar el nombre en blanco", () => {
    expect(firmanteParaGuardar("   ", {}).nombre).toBe("Sin médico registrado");
  });
});

describe("fechaFirmaNota", () => {
  it("usa el Timestamp del servidor cuando ya llegó", () => {
    const firmadoEn = { toDate: () => new Date("2026-12-05T10:00:00.000Z") };
    expect(fechaFirmaNota({ firmadoEn, actualizadoEn: "2026-12-05T09:00:00.000Z" })).toBe("2026-12-05T10:00:00.000Z");
  });

  it("si todavía no llega, cae a la última modificación conocida", () => {
    expect(fechaFirmaNota({ firmadoEn: undefined, actualizadoEn: "2026-12-05T09:00:00.000Z" })).toBe("2026-12-05T09:00:00.000Z");
    expect(fechaFirmaNota({ firmadoEn: { toDate: () => new Date("x") }, actualizadoEn: "2026-12-05T09:00:00.000Z" })).toBe("2026-12-05T09:00:00.000Z");
  });
});

describe("elaboracionDeNota", () => {
  it("una nota sin firmar no tiene elaboración", () => {
    expect(elaboracionDeNota(notaFirmada({ estado: "borrador" }), {})).toBeNull();
    expect(elaboracionDeNota(notaFirmada({ estado: "lista_revision" }), {})).toBeNull();
  });

  it("usa lo congelado al firmar aunque la cédula actual del médico sea otra", () => {
    const nota = notaFirmada({ firmante: { nombre: "Dra. Ana Ruiz", cedulaProfesional: "1111111" } });
    const e = elaboracionDeNota(nota, { cedulaProfesional: "9999999" });
    expect(e).toMatchObject({ nombre: "Dra. Ana Ruiz", cedulaProfesional: "1111111", congelada: true });
  });

  it("en una nota firmada antes de este campo, toma la identidad actual del médico", () => {
    const e = elaboracionDeNota(notaFirmada(), { cedulaProfesional: "7654321", especialidad: "Ortodoncia" });
    expect(e).toMatchObject({ nombre: "Dra. Ana Ruiz", cedulaProfesional: "7654321", especialidad: "Ortodoncia", congelada: false });
  });

  it("una nota con aclaración también cuenta como firmada", () => {
    expect(elaboracionDeNota(notaFirmada({ estado: "con_aclaracion" }), {})).not.toBeNull();
  });
});

describe("textoElaboracionNota", () => {
  it("lleva nombre, cédula y fecha y hora de la firma", () => {
    const t = textoElaboracionNota({
      nombre: "Dra. Ana Ruiz",
      cedulaProfesional: "1234567",
      especialidad: "Ortodoncia",
      firmadaEn: new Date(2026, 11, 5, 10, 32).toISOString(),
      congelada: true,
    });
    expect(t).toBe("Dra. Ana Ruiz · Ced. Prof. 1234567 · Ortodoncia · Firmada el 05/12/2026 10:32");
  });

  it("sin cédula lo dice con todas sus letras", () => {
    const t = textoElaboracionNota({ nombre: "Dr. Luis", firmadaEn: new Date(2026, 11, 5, 9, 5).toISOString(), congelada: true });
    expect(t).toContain("Cédula profesional no registrada");
  });
});

describe("la nota en el PDF del expediente", () => {
  it("una nota firmada sale con 'Elaboró' (nombre, cédula y hora)", () => {
    const nota = notaFirmada({ firmante: { nombre: "Dra. Ana Ruiz", cedulaProfesional: "1234567" } });
    const r = resumenDeNota(nota);
    expect(r.estado).toBe("Firmada");
    expect(r.texto).toContain("Profilaxis dental.");
    expect(r.texto).toContain("Elaboró: Dra. Ana Ruiz · Ced. Prof. 1234567 · Firmada el");
  });

  it("una nota firmada antes de que existiera el firmante toma la cédula de los médicos de la clínica", () => {
    const r = resumenDeNota(notaFirmada(), medicos);
    expect(r.texto).toContain("Ced. Prof. 7654321");
  });

  it("un borrador no trae 'Elaboró'", () => {
    expect(resumenDeNota(notaFirmada({ estado: "borrador" })).texto).not.toContain("Elaboró");
  });

  it("las aclaraciones salen con su motivo, texto, autor y fecha (antes salían vacías)", () => {
    const nota = notaFirmada({
      estado: "con_aclaracion",
      aclaraciones: [
        { id: "a1", motivo: "Dato omitido", contenido: "Se aplicó anestesia tópica.", autorUid: "uid1", autorNombre: "ana@clinica.mx", fecha: "2026-12-06T12:00:00.000Z" },
      ],
    });
    const texto = resumenDeNota(nota).texto;
    expect(texto).toContain("Aclaración (Dato omitido): Se aplicó anestesia tópica. — ana@clinica.mx");
  });
});
