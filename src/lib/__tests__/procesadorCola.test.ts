import { beforeEach, describe, expect, it } from "vitest";
import { procesarCola, type DependenciasProcesador } from "../procesadorCola";
import type { TareaCola, TareaDevolucion, TareaFoto } from "../colaSinConexionPuro";

const base = { clinicUid: "c1", uid: "u1", creadoEn: 1000, estado: "pendiente" as const, intentos: 0, proximoIntento: 0 };

const devolucion = (id: string, extra: Partial<TareaDevolucion> = {}): TareaDevolucion => ({
  ...base,
  id: `dev-${id}`,
  tipo: "devolucion",
  patientId: "p1",
  patientName: "Ana",
  devolucionId: id,
  input: { patientId: "p1", pagoOrigenId: "pago1", tipo: "parcial", monto: 100 } as TareaDevolucion["input"],
  ...extra,
});
const foto = (id: string, extra: Partial<TareaFoto> = {}): TareaFoto => ({
  ...base,
  id: `foto-${id}`,
  tipo: "foto",
  patientId: "p1",
  campo: "extraorales",
  blob: new Blob(["x"]),
  registro: { id, path: `r/${id}`, name: `${id}.jpg`, fecha: "2026-12-20" },
  ...extra,
});

const err = (code: string, mensaje = code) => Object.assign(new Error(mensaje), { code });

/** Dependencias falsas con un "almacén" en memoria. */
function crear(tareasIniciales: TareaCola[]) {
  const almacen = new Map<string, TareaCola>(tareasIniciales.map((t) => [t.id, t]));
  const llamadas: string[] = [];
  const comportamiento = {
    confirmar: async (_t: TareaDevolucion): Promise<{ idempotente: boolean }> => ({ idempotente: false }),
    efectos: async (_t: TareaDevolucion): Promise<void> => undefined,
    subir: async (_t: TareaFoto): Promise<void> => undefined,
  };
  let reloj = 10_000;
  const deps: DependenciasProcesador = {
    ahora: () => reloj,
    confirmarDevolucion: async (t) => {
      llamadas.push(`confirmar:${t.devolucionId}`);
      return comportamiento.confirmar(t);
    },
    aplicarEfectosDevolucion: async (t) => {
      llamadas.push(`efectos:${t.devolucionId}`);
      return comportamiento.efectos(t);
    },
    subirFoto: async (t) => {
      llamadas.push(`foto:${t.registro.id}`);
      return comportamiento.subir(t);
    },
    guardar: async (id, cambios) => {
      const actual = almacen.get(id);
      if (!actual) return null;
      const nueva = { ...actual, ...cambios } as TareaCola;
      almacen.set(id, nueva);
      return nueva;
    },
    obtener: async (id) => almacen.get(id),
    quitar: async (id) => {
      almacen.delete(id);
    },
  };
  return { deps, almacen, llamadas, comportamiento, avanzar: (ms: number) => (reloj += ms) };
}

describe("procesarCola", () => {
  let c: ReturnType<typeof crear>;
  beforeEach(() => {
    c = crear([]);
  });

  it("confirma una devolución, aplica sus efectos y la deja como confirmada", async () => {
    c = crear([devolucion("d1")]);
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r).toMatchObject({ confirmadas: 1, rechazadas: 0, sinRed: false });
    expect(c.llamadas).toEqual(["confirmar:d1", "efectos:d1"]);
    const t = c.almacen.get("dev-d1") as TareaDevolucion;
    expect(t.estado).toBe("confirmada");
    expect(t.confirmadaEn).toBeTruthy();
    expect(t.efectosAplicados).toBe(true);
  });

  it("sube las fotos y las quita de la cola", async () => {
    c = crear([foto("f1"), foto("f2")]);
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r.fotosSubidas).toBe(2);
    expect(c.almacen.size).toBe(0);
  });

  it("primero las devoluciones y luego las fotos, aunque la foto sea más vieja", async () => {
    c = crear([foto("f1", { creadoEn: 1 }), devolucion("d1", { creadoEn: 5 })]);
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(c.llamadas).toEqual(["confirmar:d1", "efectos:d1", "foto:f1"]);
  });

  it("un error de red reprograma con espera y detiene la ronda", async () => {
    c = crear([devolucion("d1"), devolucion("d2", { creadoEn: 2000 }), foto("f1")]);
    c.comportamiento.confirmar = async () => {
      throw err("unavailable");
    };
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r).toMatchObject({ sinRed: true, reprogramadas: 1, confirmadas: 0 });
    expect(c.llamadas).toEqual(["confirmar:d1"]); // no insiste con las demás
    const t = c.almacen.get("dev-d1")!;
    expect(t.estado).toBe("pendiente");
    expect(t.intentos).toBe(1);
    expect(t.proximoIntento).toBe(10_000 + 5_000);
  });

  it("no vuelve a intentar antes de su turno y sí después", async () => {
    c = crear([devolucion("d1")]);
    c.comportamiento.confirmar = async () => {
      throw err("unavailable");
    };
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    c.llamadas.length = 0;
    c.avanzar(1_000);
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(c.llamadas).toEqual([]);
    c.avanzar(5_000);
    c.comportamiento.confirmar = async () => ({ idempotente: false });
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r.confirmadas).toBe(1);
  });

  it("una devolución que el servidor rechaza queda rechazada con su razón, y la ronda sigue", async () => {
    c = crear([devolucion("d1"), devolucion("d2", { creadoEn: 2000 })]);
    c.comportamiento.confirmar = async (t) => {
      if (t.devolucionId === "d1") throw new Error("Solo hay $0.00 disponible para devolver de este pago.");
      return { idempotente: false };
    };
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r).toMatchObject({ rechazadas: 1, confirmadas: 1 });
    expect(c.almacen.get("dev-d1")).toMatchObject({ estado: "rechazada", ultimoError: "Solo hay $0.00 disponible para devolver de este pago." });
    expect(c.almacen.get("dev-d2")!.estado).toBe("confirmada");
  });

  it("un rechazo por permisos se reintenta un par de veces antes de darse por vencido", async () => {
    c = crear([devolucion("d1")]);
    c.comportamiento.confirmar = async () => {
      throw err("permission-denied");
    };
    for (let i = 0; i < 2; i++) {
      await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
      expect(c.almacen.get("dev-d1")!.estado).toBe("pendiente");
      c.avanzar(400_000);
    }
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(c.almacen.get("dev-d1")).toMatchObject({ estado: "rechazada", ultimoError: "Tu cuenta no tiene permiso para registrar esta devolución." });
  });

  it("si lo de después falla por red, no vuelve a confirmar: reanuda en los efectos", async () => {
    c = crear([devolucion("d1")]);
    let primera = true;
    c.comportamiento.efectos = async () => {
      if (primera) {
        primera = false;
        throw err("unavailable");
      }
    };
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect((c.almacen.get("dev-d1") as TareaDevolucion).confirmadaEn).toBeTruthy();
    expect(c.almacen.get("dev-d1")!.estado).toBe("pendiente");
    c.avanzar(10_000);
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(c.llamadas).toEqual(["confirmar:d1", "efectos:d1", "efectos:d1"]); // confirmó una sola vez
    expect(c.almacen.get("dev-d1")!.estado).toBe("confirmada");
  });

  it("si lo de después falla de fondo, la devolución sigue confirmada (el dinero ya está registrado)", async () => {
    c = crear([devolucion("d1")]);
    c.comportamiento.efectos = async () => {
      throw err("permission-denied");
    };
    c.avanzar(0);
    for (let i = 0; i < 4; i++) {
      await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
      c.avanzar(400_000);
    }
    const t = c.almacen.get("dev-d1")!;
    expect(t.estado).toBe("confirmada");
    expect(t.ultimoError).toBeTruthy();
    expect(c.llamadas.filter((l) => l.startsWith("confirmar"))).toHaveLength(1);
  });

  it("ya confirmada no se vuelve a confirmar aunque la ronda la encuentre pendiente", async () => {
    c = crear([devolucion("d1", { confirmadaEn: "2026-12-20T10:00:00.000Z" })]);
    await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(c.llamadas).toEqual(["efectos:d1"]);
  });

  it("no toca tareas de otra cuenta ni de otra clínica", async () => {
    c = crear([devolucion("d1", { uid: "otra" }), foto("f1", { clinicUid: "otra-clinica" })]);
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r).toMatchObject({ confirmadas: 0, fotosSubidas: 0 });
    expect(c.llamadas).toEqual([]);
  });

  it("una foto rechazada (sin permiso de Storage) queda rechazada y no se pierde", async () => {
    c = crear([foto("f1")]);
    c.comportamiento.subir = async () => {
      throw err("storage/unauthorized");
    };
    for (let i = 0; i < 3; i++) {
      await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
      c.avanzar(400_000);
    }
    expect(c.almacen.get("foto-f1")).toMatchObject({ estado: "rechazada", ultimoError: "Tu cuenta no tiene permiso para subir esta foto." });
  });

  it("si otra pestaña quitó la tarea durante la ronda, no revienta", async () => {
    c = crear([devolucion("d1")]);
    c.comportamiento.confirmar = async () => {
      c.almacen.delete("dev-d1");
      return { idempotente: false };
    };
    const r = await procesarCola([...c.almacen.values()], "c1", "u1", c.deps);
    expect(r.confirmadas).toBe(0);
    expect(c.llamadas).toEqual(["confirmar:d1"]);
  });
});
