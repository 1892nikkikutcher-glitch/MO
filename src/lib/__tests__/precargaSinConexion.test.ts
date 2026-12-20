import { describe, expect, it, vi } from "vitest";
import { modoSinConexionEncendido } from "../modoSinConexion";
import {
  DOCUMENTOS_PACIENTE,
  pacientesAPrecargar,
  SUBCOLECCIONES_PACIENTE,
  sumarDias,
  tocaPrecargar,
  type CitaParaPrecarga,
} from "../precargaSinConexion";

const cita = (patientId: string | null, fecha: string, horaInicio = "10:00", estatus = "Agendada"): CitaParaPrecarga => ({
  patientId,
  fecha,
  horaInicio,
  estatus,
});

describe("sumarDias", () => {
  it("cruza fin de mes, de año y bisiesto", () => {
    expect(sumarDias("2026-12-30", 2)).toBe("2027-01-01");
    expect(sumarDias("2026-02-27", 2)).toBe("2026-03-01");
    expect(sumarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(sumarDias("2026-12-19", 0)).toBe("2026-12-19");
  });
});

describe("pacientesAPrecargar", () => {
  const hoy = "2026-12-19";

  it("toma hoy y los 2 días siguientes, en orden de atención, sin repetir", () => {
    const ids = pacientesAPrecargar(
      [
        cita("c", "2026-12-21", "09:00"),
        cita("b", "2026-12-19", "12:00"),
        cita("a", "2026-12-19", "09:00"),
        cita("b", "2026-12-20", "09:00"), // repetido
        cita("fuera", "2026-12-22", "09:00"), // 4.º día: fuera
        cita("ayer", "2026-12-18", "09:00"), // ya pasó
      ],
      hoy
    );
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("ignora citas canceladas, reagendadas, de inasistencia y sin paciente", () => {
    const ids = pacientesAPrecargar(
      [cita("x", hoy, "09:00", "Cancelada"), cita("y", hoy, "09:00", "Reagendada"), cita("z", hoy, "09:00", "No Asistió"), cita(null, hoy), cita("ok", hoy, "09:00", "Confirmada")],
      hoy
    );
    expect(ids).toEqual(["ok"]);
  });

  it("respeta el máximo, dejando primero lo más cercano", () => {
    const citas = Array.from({ length: 10 }, (_, i) => cita(`p${i}`, hoy, `0${i}:00`));
    expect(pacientesAPrecargar(citas, hoy, 3, 4)).toEqual(["p0", "p1", "p2", "p3"]);
  });

  it("cruza el fin de año", () => {
    expect(pacientesAPrecargar([cita("a", "2027-01-01")], "2026-12-30")).toEqual(["a"]);
  });

  it("sin citas, nada", () => {
    expect(pacientesAPrecargar([], hoy)).toEqual([]);
  });
});

describe("tocaPrecargar", () => {
  it("la primera vez sí; antes de 30 min no; después sí; y con el reloj hacia atrás sí", () => {
    expect(tocaPrecargar(null, 1000)).toBe(true);
    expect(tocaPrecargar(1000, 1000 + 29 * 60_000)).toBe(false);
    expect(tocaPrecargar(1000, 1000 + 30 * 60_000)).toBe(true);
    expect(tocaPrecargar(10_000, 5000)).toBe(true);
  });
});

describe("qué se precarga", () => {
  it("cubre las mismas subcolecciones y documentos que abre cargarDatosPaciente", () => {
    expect([...SUBCOLECCIONES_PACIENTE].sort()).toEqual(
      ["comparativas", "devoluciones", "diagnosticos", "laboratorios", "membresias", "notasEvolucion", "pagos", "planTratamiento", "presupuestos", "recetas"].sort()
    );
    expect(DOCUMENTOS_PACIENTE).toEqual([
      ["historiaClinica", "respuestas"],
      ["fotos", "datos"],
    ]);
  });
});

describe("modoSinConexionEncendido", () => {
  const base = { valorLocal: null, porDefecto: false, desactivadoPorBuild: false };
  it("solo con la marca del dispositivo o por defecto, y nunca con el interruptor de emergencia", () => {
    expect(modoSinConexionEncendido(base)).toBe(false);
    expect(modoSinConexionEncendido({ ...base, valorLocal: "1" })).toBe(true);
    expect(modoSinConexionEncendido({ ...base, valorLocal: "0", porDefecto: true })).toBe(false);
    expect(modoSinConexionEncendido({ ...base, porDefecto: true })).toBe(true);
    expect(modoSinConexionEncendido({ ...base, valorLocal: "1", desactivadoPorBuild: true })).toBe(false);
  });
});

describe("precargarExpedientes", () => {
  it("lee todas las subcolecciones de cada paciente, sigue aunque una falle y se detiene si `seguir` dice que no", async () => {
    const lecturas: string[] = [];
    vi.resetModules();
    vi.doMock("firebase/firestore", () => ({
      collection: (_db: unknown, ruta: string) => ({ ruta }),
      doc: (_db: unknown, ruta: string, id: string) => ({ ruta: `${ruta}/${id}` }),
      getDocs: async (c: { ruta: string }) => {
        lecturas.push(c.ruta);
        if (c.ruta.endsWith("/recetas")) throw new Error("permission-denied");
        return {};
      },
      getDoc: async (d: { ruta: string }) => {
        lecturas.push(d.ruta);
        return {};
      },
    }));
    const { precargarExpedientes } = await import("../precargaSinConexion");
    const r = await precargarExpedientes({ db: {} as never, clinicUid: "CLI", ids: ["p1", "p2"], seguir: () => true, concurrencia: 1 });
    expect(r).toEqual({ pacientes: 2, lecturasFallidas: 2 });
    expect(lecturas).toHaveLength(2 * (SUBCOLECCIONES_PACIENTE.length + DOCUMENTOS_PACIENTE.length));
    expect(lecturas.some((l) => l.includes("/pacientes/p2/pagos"))).toBe(true);

    lecturas.length = 0;
    let vueltas = 0;
    const parcial = await precargarExpedientes({ db: {} as never, clinicUid: "CLI", ids: ["p1", "p2", "p3"], seguir: () => vueltas++ < 1, concurrencia: 1 });
    expect(parcial.pacientes).toBe(1); // se cortó tras el primero
    vi.doUnmock("firebase/firestore");
  });
});
