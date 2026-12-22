/** Cola de trabajo pendiente de este dispositivo — la parte con almacenamiento (IndexedDB, vía `idb`). Los archivos
 * (fotos) viven aquí como Blob: IndexedDB los guarda tal cual, a diferencia de localStorage. Lo puro (tipos, reintentos,
 * clasificación de errores) está en `colaSinConexionPuro.ts`.
 *
 * Varias pestañas de la misma cuenta comparten esta base: cada cambio avisa a las demás por `BroadcastChannel`, y quien
 * procesa la cola toma un candado (`navigator.locks`) para que dos pestañas no suban lo mismo a la vez. Aun si lo
 * hicieran, todo lo que se envía es idempotente (la devolución por su id; la foto por su ruta fija). */

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { EstadoTarea, TareaCola } from "./colaSinConexionPuro";

const DB_NOMBRE = "mo-cola-sin-conexion";
const DB_VERSION = 1;
const STORE = "tareas";
const CANAL = "mo-cola-sin-conexion";

interface ColaDB extends DBSchema {
  tareas: {
    key: string;
    value: TareaCola;
    indexes: { porClinica: string };
  };
}

let dbPromise: Promise<IDBPDatabase<ColaDB>> | null = null;

function abrir(): Promise<IDBPDatabase<ColaDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ColaDB>(DB_NOMBRE, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("porClinica", "clinicUid");
      },
    });
    // Si el navegador no deja abrirla (modo privado, bloqueo), la siguiente llamada vuelve a intentar.
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

// ---------- Estado compartido con la interfaz ----------

let instantanea: readonly TareaCola[] = [];
const oyentes = new Set<() => void>();
let canal: BroadcastChannel | null = null;
let iniciado = false;

function notificar() {
  oyentes.forEach((o) => o());
}

async function recargar(): Promise<void> {
  try {
    const db = await abrir();
    const todas = await db.getAll(STORE);
    todas.sort((a, b) => a.creadoEn - b.creadoEn);
    instantanea = todas;
  } catch (err) {
    console.error("No se pudo leer la cola de pendientes", err);
  }
  notificar();
}

function iniciar() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  if (typeof BroadcastChannel !== "undefined") {
    canal = new BroadcastChannel(CANAL);
    canal.onmessage = () => void recargar();
  }
  void recargar();
}

async function cambioHecho() {
  await recargar();
  canal?.postMessage("cambio");
}

export function suscribirCola(oyente: () => void): () => void {
  iniciar();
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function leerCola(): readonly TareaCola[] {
  return instantanea;
}

export const COLA_VACIA: readonly TareaCola[] = [];

// ---------- Operaciones ----------

export async function agregarTarea(tarea: TareaCola): Promise<void> {
  const db = await abrir();
  await db.put(STORE, tarea);
  await cambioHecho();
}

export async function obtenerTarea(id: string): Promise<TareaCola | undefined> {
  const db = await abrir();
  return db.get(STORE, id);
}

/** Cambia solo algunos campos. Si la tarea ya no existe (otra pestaña la quitó) no hace nada y devuelve null. */
export async function actualizarTarea<T extends TareaCola>(id: string, cambios: Partial<T>): Promise<TareaCola | null> {
  const db = await abrir();
  const tx = db.transaction(STORE, "readwrite");
  const actual = await tx.store.get(id);
  if (!actual) {
    await tx.done;
    return null;
  }
  const nueva = { ...actual, ...cambios } as TareaCola;
  await tx.store.put(nueva);
  await tx.done;
  await cambioHecho();
  return nueva;
}

export async function quitarTarea(id: string): Promise<void> {
  const db = await abrir();
  await db.delete(STORE, id);
  await cambioHecho();
}

export async function cambiarEstado(id: string, estado: EstadoTarea, ultimoError?: string): Promise<void> {
  await actualizarTarea(id, { estado, ...(ultimoError !== undefined ? { ultimoError } : {}) });
}

/** Solo para pruebas: vacía la base. */
export async function vaciarColaParaPruebas(): Promise<void> {
  const db = await abrir();
  await db.clear(STORE);
  await cambioHecho();
}

// ---------- Un solo procesador a la vez ----------

let procesandoEnEstaPestana = false;

/** Corre `trabajo` solo si ninguna otra pestaña (ni esta) está procesando la cola. Devuelve false si no pudo entrar. */
export async function conCandadoDeCola(trabajo: () => Promise<void>): Promise<boolean> {
  if (procesandoEnEstaPestana) return false;
  procesandoEnEstaPestana = true;
  try {
    const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
    if (!locks) {
      await trabajo();
      return true;
    }
    let entro = false;
    await locks.request("mo-cola-sin-conexion", { ifAvailable: true }, async (candado) => {
      if (!candado) return;
      entro = true;
      await trabajo();
    });
    return entro;
  } finally {
    procesandoEnEstaPestana = false;
  }
}
