import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildProximaCitaTexto } from "../formatosWhatsapp";
import type { CitaAgenda } from "../patientData";

function cita(overrides: Partial<CitaAgenda>): CitaAgenda {
  return {
    id: overrides.id ?? "c1",
    folio: "1",
    recursoId: "",
    patientId: "p1",
    paciente: "Paciente Uno",
    tratamientos: [],
    comentarios: "",
    fecha: "2026-09-10",
    horaInicio: "09:00",
    horaFin: "10:00",
    estatus: "Confirmada",
    recurrenciaId: null,
    ...overrides,
  } as CitaAgenda;
}

describe("buildProximaCitaTexto", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 4, 12, 0, 0)); // 2026-09-04, hoy
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("no cuenta la cita de hoy mismo como 'próxima' (la que se está pagando ahora)", () => {
    const citas = [cita({ id: "hoy", fecha: "2026-09-04", horaInicio: "16:00" })];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).not.toContain("próxima cita es el");
    expect(texto).toContain("Aún no tiene una próxima cita agendada");
  });

  it("muestra una cita realmente futura", () => {
    const citas = [cita({ id: "futura", fecha: "2026-09-10", horaInicio: "14:30" })];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).toBe("\n\nSu próxima cita es el 10 de septiembre de 2026 a las 02:30 PM.");
  });

  it("no cuenta una cita reagendada con fecha futura (esa fecha vieja ya no es real)", () => {
    const citas = [cita({ id: "reagendada", fecha: "2026-09-10", estatus: "Reagendada" })];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).toContain("Aún no tiene una próxima cita agendada");
  });

  it("no cuenta una cita cancelada con fecha futura", () => {
    const citas = [cita({ id: "cancelada", fecha: "2026-09-10", estatus: "Cancelada" })];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).toContain("Aún no tiene una próxima cita agendada");
  });

  it("de varias citas futuras, elige la más próxima", () => {
    const citas = [
      cita({ id: "lejana", fecha: "2026-10-01", horaInicio: "09:00" }),
      cita({ id: "cercana", fecha: "2026-09-06", horaInicio: "11:00" }),
    ];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).toBe("\n\nSu próxima cita es el 6 de septiembre de 2026 a las 11:00 AM.");
  });

  it("ignora citas de otro paciente", () => {
    const citas = [cita({ id: "otro", patientId: "p2", fecha: "2026-09-10" })];
    const texto = buildProximaCitaTexto(citas, "p1", "2026-09-04");
    expect(texto).toContain("Aún no tiene una próxima cita agendada");
  });

  it("entiende la fecha del pago en DD/MM/AAAA (como la guardan los pagos) y no escribe NaN", () => {
    const texto = buildProximaCitaTexto([], "p1", "04/09/2026");
    expect(texto).not.toContain("NaN");
    expect(texto).toContain("2027");
  });

  it("dice el costo estimado de la próxima cita cuando lo trae", () => {
    const citas = [cita({ id: "f", fecha: "2026-09-10", horaInicio: "14:30", costo: "$1,200" })];
    expect(buildProximaCitaTexto(citas, "p1", "2026-09-04")).toBe(
      "\n\nSu próxima cita es el 10 de septiembre de 2026 a las 02:30 PM. Costo estimado: $1,200."
    );
  });

  it("un costo escrito solo con números lleva el signo de pesos", () => {
    const citas = [cita({ id: "f", fecha: "2026-09-10", horaInicio: "14:30", costo: "1200" })];
    expect(buildProximaCitaTexto(citas, "p1", "2026-09-04")).toContain("Costo estimado: $1200.");
  });

  it("un costo sin ningún número (ej. 'por definir') no se anuncia", () => {
    const citas = [cita({ id: "f", fecha: "2026-09-10", horaInicio: "14:30", costo: "por definir" })];
    expect(buildProximaCitaTexto(citas, "p1", "2026-09-04")).not.toContain("Costo estimado");
  });
});

describe("costo en la confirmación de la cita", () => {
  it("una plantilla que ya usa {{costo}} no se toca", async () => {
    const { plantillaConCosto, formatosWhatsAppInicial } = await import("../formatosWhatsapp");
    expect(plantillaConCosto(formatosWhatsAppInicial.confirmacionCita, true)).toBe(formatosWhatsAppInicial.confirmacionCita);
  });

  it("una plantilla personalizada sin {{costo}} lo recibe tras el primer párrafo si la cita tiene costo", async () => {
    const { plantillaConCosto } = await import("../formatosWhatsapp");
    expect(plantillaConCosto("Hola {{paciente}}.\n\nConfirme su cita.", true)).toBe(
      "Hola {{paciente}}.\n\nCosto estimado: *{{costo}}*\n\nConfirme su cita."
    );
    expect(plantillaConCosto("Hola {{paciente}}.", true)).toBe("Hola {{paciente}}.\n\nCosto estimado: *{{costo}}*");
  });

  it("sin costo capturado la plantilla se queda como está", async () => {
    const { plantillaConCosto } = await import("../formatosWhatsapp");
    expect(plantillaConCosto("Hola {{paciente}}.\n\nConfirme su cita.", false)).toBe("Hola {{paciente}}.\n\nConfirme su cita.");
  });
});

describe("saldo de cashback en el recibo", () => {
  it("la plantilla inicial ya lo lleva, después de la próxima cita", async () => {
    const { formatosWhatsAppInicial, plantillaConSaldoCashback } = await import("../formatosWhatsapp");
    expect(formatosWhatsAppInicial.reciboPago).toContain("{{proximaCita}}{{saldoCashback}}");
    expect(plantillaConSaldoCashback(formatosWhatsAppInicial.reciboPago)).toBe(formatosWhatsAppInicial.reciboPago);
  });

  it("una plantilla guardada sin la variable lo recibe después de la próxima cita, o al final si tampoco la usa", async () => {
    const { plantillaConSaldoCashback } = await import("../formatosWhatsapp");
    expect(plantillaConSaldoCashback("Total {{total}}{{proximaCita}}\n\nGracias")).toBe("Total {{total}}{{proximaCita}}{{saldoCashback}}\n\nGracias");
    expect(plantillaConSaldoCashback("Total {{total}}\n")).toBe("Total {{total}}{{saldoCashback}}");
  });
});
