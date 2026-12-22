import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  actualizarTarea,
  agregarTarea,
  conCandadoDeCola,
  leerCola,
  obtenerTarea,
  quitarTarea,
  vaciarColaParaPruebas,
} from "../colaSinConexion";
import type { TareaDevolucion, TareaFoto } from "../colaSinConexionPuro";

const base = { clinicUid: "c1", uid: "u1", estado: "pendiente" as const, intentos: 0, proximoIntento: 0 };
const devolucion = (id: string, creadoEn: number): TareaDevolucion => ({
  ...base,
  id: `dev-${id}`,
  creadoEn,
  tipo: "devolucion",
  patientId: "p1",
  patientName: "Ana",
  devolucionId: id,
  input: { patientId: "p1", pagoOrigenId: "pago1", tipo: "parcial", monto: 100 } as TareaDevolucion["input"],
});

describe("colaSinConexion (IndexedDB, vía fake-indexeddb)", () => {
  beforeEach(async () => {
    await vaciarColaParaPruebas();
  });

  it("guarda, lee ordenado por creación y quita", async () => {
    await agregarTarea(devolucion("b", 2000));
    await agregarTarea(devolucion("a", 1000));
    expect(leerCola().map((t) => t.id)).toEqual(["dev-a", "dev-b"]);
    await quitarTarea("dev-a");
    expect(leerCola().map((t) => t.id)).toEqual(["dev-b"]);
  });

  it("actualiza solo los campos indicados y devuelve la tarea nueva", async () => {
    await agregarTarea(devolucion("a", 1000));
    const nueva = await actualizarTarea<TareaDevolucion>("dev-a", { estado: "rechazada", ultimoError: "no" });
    expect(nueva).toMatchObject({ estado: "rechazada", ultimoError: "no", devolucionId: "a", patientName: "Ana" });
    expect((await obtenerTarea("dev-a"))?.estado).toBe("rechazada");
  });

  it("actualizar una tarea que ya no existe no la resucita", async () => {
    expect(await actualizarTarea("nada", { estado: "rechazada" })).toBeNull();
    expect(leerCola()).toHaveLength(0);
  });

  it("guarda el archivo de una foto y lo devuelve íntegro", async () => {
    const foto: TareaFoto = {
      ...base,
      id: "foto-1",
      creadoEn: 1,
      tipo: "foto",
      patientId: "p1",
      campo: "extraorales",
      blob: new Blob(["contenido de la foto"], { type: "image/jpeg" }),
      registro: { id: "1", path: "r/1", name: "1.jpg", fecha: "2026-12-20" },
    };
    await agregarTarea(foto);
    const leida = (await obtenerTarea("foto-1")) as TareaFoto;
    expect(leida.blob.type).toBe("image/jpeg");
    expect(await leida.blob.text()).toBe("contenido de la foto");
  });

  it("el candado no deja procesar dos veces a la vez", async () => {
    let dentro = 0;
    let maximo = 0;
    const trabajo = async () => {
      dentro++;
      maximo = Math.max(maximo, dentro);
      await new Promise((r) => setTimeout(r, 20));
      dentro--;
    };
    const [a, b] = await Promise.all([conCandadoDeCola(trabajo), conCandadoDeCola(trabajo)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(maximo).toBe(1);
    expect(await conCandadoDeCola(trabajo)).toBe(true); // ya liberado
  });
});
