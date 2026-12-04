import { describe, expect, it } from "vitest";
import { armarMensajeInstalacion, problemaDeSolicitud, type SolicitudInstalacion } from "../instalacionAsistida";

const base: SolicitudInstalacion = {
  nombre: "  Dra. Ana Mendoza ",
  whatsapp: "(55) 1234-5678",
  origen: "excel",
  pacientes: "50 a 200",
  forma: "videollamada",
  horario: "Tarde",
  nota: "",
};

describe("solicitud de instalación asistida", () => {
  it("pide nombre y un WhatsApp de 10 dígitos", () => {
    expect(problemaDeSolicitud(base)).toBeNull();
    expect(problemaDeSolicitud({ ...base, nombre: "   " })).toMatch(/nombre/i);
    expect(problemaDeSolicitud({ ...base, whatsapp: "123" })).toMatch(/WhatsApp/);
    expect(problemaDeSolicitud({ ...base, whatsapp: "55 1234 5678" })).toBeNull();
  });

  it("el mensaje lleva todo lo necesario para contactar y preparar la instalación", () => {
    const m = armarMensajeInstalacion(base);
    expect(m).toContain("INSTALACIÓN ASISTIDA");
    expect(m).toContain("Nombre: Dra. Ana Mendoza");
    expect(m).toContain("WhatsApp: 5512345678");
    expect(m).toContain("Excel o una hoja de cálculo");
    expect(m).toContain("50 a 200");
    expect(m).toContain("videollamada");
    expect(m).toContain("Tarde");
    expect(m).not.toContain("Notas:");
  });

  it("incluye las notas solo si las hay y nunca pasa del tope de la sugerencia", () => {
    expect(armarMensajeInstalacion({ ...base, nota: "Tengo dos consultorios" })).toContain("Notas: Tengo dos consultorios");
    expect(armarMensajeInstalacion({ ...base, nota: "x".repeat(5000) }).length).toBeLessThanOrEqual(2000);
  });
});
