import { describe, expect, it } from "vitest";
import {
  clasificarErrorDeCola,
  devolucionesPendientesComoCompletadas,
  esDeEstaCuenta,
  esRechazoDePermiso,
  lista,
  mezclarFotosPendientes,
  resumirCola,
  retrasoDeReintentoMs,
  textoDePendientes,
  type TareaDevolucion,
  type TareaFoto,
} from "../colaSinConexionPuro";
import { calcularDisponibleDevolucion, resumenDesdeDevoluciones } from "../devolucionesPago";
import type { Pago } from "../patientData";

const base = { clinicUid: "c1", uid: "u1", creadoEn: 1000, estado: "pendiente" as const, intentos: 0, proximoIntento: 0 };

const devolucion = (id: string, monto: number, extra: Partial<TareaDevolucion> = {}): TareaDevolucion => ({
  ...base,
  id: `dev-${id}`,
  tipo: "devolucion",
  patientId: "p1",
  patientName: "Ana",
  devolucionId: id,
  input: {
    patientId: "p1",
    pagoOrigenId: "pago1",
    tipo: "parcial",
    monto,
    metodo: "efectivo",
    motivo: "error_cobro",
    efectoTratamiento: "solo_financiero",
    montoNoAsignadoTratamientos: monto,
    recibidoPor: { nombre: "Ana" },
  } as TareaDevolucion["input"],
  ...extra,
});

const foto = (id: string, campo: TareaFoto["campo"], extra: Partial<TareaFoto> = {}): TareaFoto => ({
  ...base,
  id: `foto-${id}`,
  tipo: "foto",
  patientId: "p1",
  campo,
  blob: new Blob(["x"], { type: "image/jpeg" }),
  registro: { id, path: `ruta/${id}`, name: `${id}.jpg`, fecha: "2026-12-20T10:00:00.000Z" },
  ...extra,
});

describe("retrasoDeReintentoMs", () => {
  it("crece y se queda en 5 minutos", () => {
    expect([1, 2, 3, 4, 5, 6, 40].map(retrasoDeReintentoMs)).toEqual([5_000, 15_000, 45_000, 120_000, 300_000, 300_000, 300_000]);
  });
  it("trata 0 como el primer escalón", () => {
    expect(retrasoDeReintentoMs(0)).toBe(5_000);
  });
});

describe("clasificarErrorDeCola", () => {
  it("errores de red de Firebase se reintentan", () => {
    for (const code of ["unavailable", "deadline-exceeded", "aborted", "storage/retry-limit-exceeded"]) {
      expect(clasificarErrorDeCola(Object.assign(new Error("x"), { code }))).toBe("red");
    }
  });
  it("permisos y datos inexistentes son rechazos", () => {
    for (const code of ["permission-denied", "not-found", "storage/unauthorized", "invalid-argument"]) {
      expect(clasificarErrorDeCola(Object.assign(new Error("x"), { code }))).toBe("rechazo");
    }
  });
  it("una validación de la devolución (Error sin código) es rechazo", () => {
    expect(clasificarErrorDeCola(new Error("Solo hay $100.00 disponible para devolver de este pago."))).toBe("rechazo");
    expect(clasificarErrorDeCola(new Error("El pago original ya no existe."))).toBe("rechazo");
  });
  it("mensajes de red sin código se reintentan", () => {
    expect(clasificarErrorDeCola(new Error("Failed to get document because the client is offline."))).toBe("red");
    expect(clasificarErrorDeCola(new Error("No se pudo subir la foto (tardó demasiado). Verifica tu conexión"))).toBe("red");
    expect(clasificarErrorDeCola(new TypeError("Failed to fetch"))).toBe("red");
  });
  it("esRechazoDePermiso solo reconoce permisos", () => {
    expect(esRechazoDePermiso(Object.assign(new Error(), { code: "permission-denied" }))).toBe(true);
    expect(esRechazoDePermiso(Object.assign(new Error(), { code: "not-found" }))).toBe(false);
    expect(esRechazoDePermiso(new Error("x"))).toBe(false);
  });
});

describe("lista y esDeEstaCuenta", () => {
  it("solo toca procesar lo pendiente cuyo turno ya llegó", () => {
    expect(lista(devolucion("a", 10), 5)).toBe(true);
    expect(lista(devolucion("a", 10, { proximoIntento: 100 }), 5)).toBe(false);
    expect(lista(devolucion("a", 10, { estado: "rechazada" }), 5)).toBe(false);
    expect(lista(devolucion("a", 10, { estado: "confirmada" }), 5)).toBe(false);
  });
  it("no mezcla cuentas ni clínicas", () => {
    const t = devolucion("a", 10);
    expect(esDeEstaCuenta(t, "c1", "u1")).toBe(true);
    expect(esDeEstaCuenta(t, "c1", "u2")).toBe(false);
    expect(esDeEstaCuenta(t, "c2", "u1")).toBe(false);
    expect(esDeEstaCuenta(t, null, "u1")).toBe(false);
    expect(esDeEstaCuenta(t, "c1", undefined)).toBe(false);
  });
});

describe("resumirCola y textoDePendientes", () => {
  it("cuenta por tipo y estado", () => {
    const r = resumirCola([
      devolucion("a", 10),
      devolucion("b", 10, { estado: "rechazada" }),
      devolucion("c", 10, { estado: "confirmada" }),
      foto("f1", "extraorales"),
      foto("f2", "extraorales"),
      foto("f3", "perfil", { estado: "rechazada" }),
    ]);
    expect(r).toMatchObject({
      devolucionesPendientes: 1,
      devolucionesRechazadas: 1,
      devolucionesConfirmadas: 1,
      fotosPendientes: 2,
      fotosRechazadas: 1,
      sinEnviar: 3,
      requiereAtencion: true,
    });
  });
  it("una cola vacía no pide nada", () => {
    expect(resumirCola([])).toMatchObject({ sinEnviar: 0, requiereAtencion: false });
  });
  it("solo pendientes no pide atención", () => {
    expect(resumirCola([foto("f1", "perfil")]).requiereAtencion).toBe(false);
  });
  it("el texto usa singular y plural", () => {
    expect(textoDePendientes({ devolucionesPendientes: 1, fotosPendientes: 0 })).toBe("1 devolución por confirmar");
    expect(textoDePendientes({ devolucionesPendientes: 2, fotosPendientes: 1 })).toBe("2 devoluciones por confirmar · 1 foto por subir");
    expect(textoDePendientes({ devolucionesPendientes: 0, fotosPendientes: 3 })).toBe("3 fotos por subir");
    expect(textoDePendientes({ devolucionesPendientes: 0, fotosPendientes: 0 })).toBe("");
  });
});

describe("devolucionesPendientesComoCompletadas", () => {
  const pago = { id: "pago1", total: 500, lineas: [] } as unknown as Pago;
  it("las pendientes reducen lo disponible del pago, las rechazadas no", () => {
    const tareas = [devolucion("a", 200), devolucion("b", 100, { estado: "rechazada" })];
    const comoCompletadas = devolucionesPendientesComoCompletadas(tareas, "p1");
    expect(comoCompletadas).toHaveLength(1);
    const disponible = calcularDisponibleDevolucion(pago, resumenDesdeDevoluciones("pago1", comoCompletadas));
    expect(disponible.totalDevuelto).toBe(200);
    expect(disponible.disponible).toBe(300);
  });
  it("solo las del paciente indicado", () => {
    expect(devolucionesPendientesComoCompletadas([devolucion("a", 200)], "otro")).toHaveLength(0);
  });
});

describe("mezclarFotosPendientes", () => {
  const url = (t: TareaFoto) => `blob:local/${t.registro.id}`;
  const servidor = {
    extraorales: [{ id: "s1", url: "https://x/s1", path: "p/s1", name: "s1.jpg", fecha: "2026-01-01" }],
    intraorales: [],
    perfil: { id: "viejo", url: "https://x/viejo", path: "p/viejo", name: "v.jpg", fecha: "2026-01-01" },
  };
  it("sin pendientes devuelve el mismo objeto", () => {
    expect(mezclarFotosPendientes(servidor, [], "p1", url)).toBe(servidor);
  });
  it("agrega las pendientes a su lista con la marca y la dirección local", () => {
    const m = mezclarFotosPendientes(servidor, [foto("f1", "extraorales")], "p1", url);
    expect(m.extraorales.map((f) => f.id)).toEqual(["s1", "f1"]);
    expect(m.extraorales[1]).toMatchObject({ pendiente: true, url: "blob:local/f1" });
    expect(m.extraorales[0].pendiente).toBeUndefined();
    expect(servidor.extraorales).toHaveLength(1); // no muta lo original
  });
  it("una foto de las de una sola reemplaza a la del servidor mientras espera", () => {
    const m = mezclarFotosPendientes(servidor, [foto("nueva", "perfil")], "p1", url);
    expect(m.perfil).toMatchObject({ id: "nueva", pendiente: true });
  });
  it("crea la lista si el expediente aún no la tenía", () => {
    const m = mezclarFotosPendientes(servidor, [foto("r1", "radiografias")], "p1", url);
    expect(m.radiografias?.map((f) => f.id)).toEqual(["r1"]);
  });
  it("ignora otros pacientes y las rechazadas", () => {
    const m = mezclarFotosPendientes(
      servidor,
      [foto("f1", "extraorales", { patientId: "otro" }), foto("f2", "extraorales", { estado: "rechazada" })],
      "p1",
      url
    );
    expect(m.extraorales).toHaveLength(1);
  });
  it("no duplica si la foto ya está en el servidor", () => {
    const m = mezclarFotosPendientes(servidor, [foto("s1", "extraorales")], "p1", url);
    expect(m.extraorales).toHaveLength(1);
  });
});
