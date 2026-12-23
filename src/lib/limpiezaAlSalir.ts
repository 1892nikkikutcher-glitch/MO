import { clearIndexedDbPersistence, disableNetwork, enableNetwork, terminate } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { claveMarcaPendientes, clavesPorBorrarAlSalir, uidsConMarcaDePendientes } from "@/lib/limpiezaAlSalirPuro";

/** Parte con efectos de la limpieza al cerrar sesión (la decisión vive en `limpiezaAlSalirPuro.ts`). Todo va en
 * try/catch: cerrar sesión nunca debe quedarse trabado por un almacenamiento que no responde. */

function clavesDeAlmacenamiento(): string[] {
  try {
    const claves: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const c = localStorage.key(i);
      if (c) claves.push(c);
    }
    return claves;
  } catch {
    return [];
  }
}

export function clavesActualesDeAlmacenamiento(): string[] {
  return clavesDeAlmacenamiento();
}

/** ¿Hay en este dispositivo cambios sin enviar de alguna cuenta que ya cerró sesión? (para el aviso de la pantalla de entrada) */
export function hayPendientesDeOtraSesion(): boolean {
  return uidsConMarcaDePendientes(clavesDeAlmacenamiento()).length > 0;
}

export function marcarPendientesAlSalir(uid: string): void {
  try {
    localStorage.setItem(claveMarcaPendientes(uid), String(Date.now()));
  } catch {
    // sin almacenamiento: no hay forma de dejar la marca; la caché de todos modos no se borra en este cierre
  }
}

export function quitarMarcaDePendientes(uid: string): void {
  try {
    localStorage.removeItem(claveMarcaPendientes(uid));
  } catch {
    // no crítico
  }
}

export function existeMarcaDePendientes(uid: string): boolean {
  try {
    return localStorage.getItem(claveMarcaPendientes(uid)) !== null;
  } catch {
    return false;
  }
}

export type ResultadoDeLimpieza = { cacheBorrada: boolean; motivoDeFallo?: string };

const ESPERA_MAXIMA_MS = 8000;

/** Borra la caché de Firestore del dispositivo (expedientes que dejó el modo sin conexión) y las claves que
 * identifican a la cuenta. Debe llamarse DESPUÉS de cerrar la sesión de Auth. Termina el cliente de Firestore (el SDK
 * lo exige para borrar la caché), así que la página debe recargarse después: sin recargar, esta pestaña no podría
 * volver a leer ni escribir datos. */
export async function limpiarDatosDelDispositivo(uid: string): Promise<ResultadoDeLimpieza> {
  // localStorage primero: es lo que decide a qué clínica se abre y con qué rol, y no depende de nada asíncrono.
  try {
    for (const clave of clavesPorBorrarAlSalir(clavesDeAlmacenamiento(), uid)) localStorage.removeItem(clave);
  } catch {
    // no crítico
  }

  let tiempo: ReturnType<typeof setTimeout> | undefined;
  try {
    const borrado = (async () => {
      await terminate(db);
      await clearIndexedDbPersistence(db);
    })();
    const plazo = new Promise<never>((_, rechazar) => {
      tiempo = setTimeout(() => rechazar(new Error("tiempo agotado al borrar la caché")), ESPERA_MAXIMA_MS);
    });
    await Promise.race([borrado, plazo]);
    return { cacheBorrada: true };
  } catch (err) {
    // Otra pestaña con MO abierto puede estar usando la caché: se recarga de todos modos y se avisa en consola.
    const motivo = err instanceof Error ? err.message : String(err);
    console.warn("[MO] No se pudo borrar la caché local al cerrar sesión:", motivo);
    return { cacheBorrada: false, motivoDeFallo: motivo };
  } finally {
    if (tiempo) clearTimeout(tiempo);
  }
}

const ESPERA_CAMBIO_DE_CUENTA_MS = 500;

/** Cierra la sesión SIN perder los cambios que esperan conexión.
 *
 * Con cambios pendientes, si la conexión vuelve justo mientras se cierra la sesión, Firestore alcanza a mandarlos
 * con la sesión ya sin token: el servidor los rechaza (PERMISSION_DENIED) y el SDK los descarta para siempre. Se
 * comprobó con un paciente creado sin conexión: se perdía al regresar la red en ese instante. Por eso la red de
 * Firestore se apaga mientras se cierra la sesión y se enciende cuando el SDK ya cambió de cuenta; los cambios
 * quedan en la cola de ESTA cuenta y salen cuando ella vuelve a entrar. */
export async function cerrarSesionConservandoPendientes(cerrar: () => Promise<unknown>): Promise<void> {
  try {
    await disableNetwork(db);
  } catch {
    // si no se pudo apagar, se cierra igual: es el comportamiento de siempre
  }
  try {
    await cerrar();
    await new Promise((r) => setTimeout(r, ESPERA_CAMBIO_DE_CUENTA_MS));
  } finally {
    try {
      await enableNetwork(db);
    } catch {
      // no crítico: al recargar o volver a entrar se reconecta
    }
  }
}
