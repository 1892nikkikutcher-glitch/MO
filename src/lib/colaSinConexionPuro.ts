/** Cola de trabajo pendiente de este dispositivo (Fase 4 del modo sin conexión) — la parte pura: tipos, cuándo
 * reintentar, qué error es de red y cuál es un rechazo de verdad, y los resúmenes para los avisos. Sin IndexedDB ni
 * React, para probarla con relojes y errores falsos. La parte con almacenamiento está en `colaSinConexion.ts`.
 *
 * Qué entra aquí: lo que Firestore NO sabe dejar en cola por sí solo.
 *  - Devoluciones de pago: son una transacción (devolución + resumen + corte de caja + bitácora), y una transacción no
 *    se puede hacer sin servidor. Se guardan aquí hasta que haya conexión y NO mueven saldo ni corte de caja hasta
 *    que el servidor las confirma.
 *  - Fotos: Firebase Storage no tiene cola; el archivo espera aquí y su registro en el expediente se crea hasta que el
 *    archivo ya está arriba (así nadie ve una foto "rota"). */

import type { DevolucionInput } from "./devolucionesPago";
import type { DevolucionPago, FotoPaciente } from "./patientData";
import { construirDevolucion } from "./devolucionesPago";

export type EstadoTarea =
  /** Esperando conexión (o un reintento). */
  | "pendiente"
  /** El servidor la rechazó con una razón de fondo: no se reintenta sola, una persona decide. */
  | "rechazada"
  /** Solo devoluciones: el servidor ya la confirmó. Se queda hasta que quien la registró lo vea (ya puede entregar el dinero). */
  | "confirmada";

type TareaBase = {
  id: string;
  clinicUid: string;
  /** Quién la creó: solo esa cuenta la procesa (la devolución queda a su nombre). */
  uid: string;
  creadoEn: number;
  estado: EstadoTarea;
  intentos: number;
  /** Desde cuándo (ms) vale la pena volver a intentarla. */
  proximoIntento: number;
  ultimoError?: string;
};

export type TareaDevolucion = TareaBase & {
  tipo: "devolucion";
  patientId: string;
  patientName: string;
  devolucionId: string;
  input: DevolucionInput;
  /** Ya se aplicaron los efectos de después de confirmar (devolver el cashback del pago). */
  efectosAplicados?: boolean;
  /** ISO — cuándo la confirmó el servidor. */
  confirmadaEn?: string;
};

/** Dónde se guarda la foto en el expediente. Los tres primeros son una sola foto (la nueva reemplaza a la anterior). */
export type CampoFotoCola =
  | "perfil"
  | "ineFrente"
  | "ineReverso"
  | "extraorales"
  | "intraorales"
  | "radiografias"
  | "documentos"
  | "notasEvolucion";

export const CAMPOS_DE_UNA_FOTO: readonly CampoFotoCola[] = ["perfil", "ineFrente", "ineReverso"];

export const esCampoDeUnaFoto = (campo: CampoFotoCola) => CAMPOS_DE_UNA_FOTO.includes(campo);

export type TareaFoto = TareaBase & {
  tipo: "foto";
  patientId: string;
  campo: CampoFotoCola;
  blob: Blob;
  /** La foto tal como se guardará en el expediente, menos la dirección de descarga (se conoce al subirla). */
  registro: Omit<FotoPaciente, "url">;
};

export type TareaCola = TareaDevolucion | TareaFoto;

/** Cuántos segundos esperar antes del intento N (el primero ya se hizo): 5 s, 15 s, 45 s, 2 min, 5 min y de ahí 5 min. */
export function retrasoDeReintentoMs(intentos: number): number {
  const escalones = [5_000, 15_000, 45_000, 120_000, 300_000];
  return escalones[Math.min(Math.max(intentos, 1), escalones.length) - 1];
}

export type ClaseDeError = "red" | "rechazo";

const CODIGOS_DE_RED = new Set([
  "unavailable",
  "deadline-exceeded",
  "aborted",
  "cancelled",
  "resource-exhausted",
  "internal",
  "unknown",
  "storage/retry-limit-exceeded",
  "storage/unknown",
  "storage/canceled",
  "storage/server-file-wrong-size",
]);

/** Un error de red o de servidor ocupado se reintenta solo; uno que dice "no" (validación, permisos, el pago ya no
 * existe) no mejora por reintentar y lo debe ver una persona. Los errores de Firebase traen `code`; los de validación de
 * `completarDevolucion` son `Error` sin código. */
export function clasificarErrorDeCola(err: unknown): ClaseDeError {
  const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : "";
  if (code) {
    if (CODIGOS_DE_RED.has(code)) return "red";
    // La sesión puede estar renovando su permiso un momento: se trata como rechazo solo si insiste (ver `intentosParaRechazar`).
    return "rechazo";
  }
  const mensaje = err instanceof Error ? err.message : String(err ?? "");
  if (/offline|network|failed to fetch|timeout|timed out|tardó demasiado|unavailable|conexi[oó]n/i.test(mensaje)) return "red";
  return "rechazo";
}

/** Los rechazos por permisos pueden ser pasajeros (el permiso se está renovando): se reintentan unas veces antes de darse por vencidos. */
export function esRechazoDePermiso(err: unknown): boolean {
  const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : "";
  return code === "permission-denied" || code === "unauthenticated" || code === "storage/unauthorized" || code === "storage/unauthenticated";
}
export const INTENTOS_ANTES_DE_RECHAZAR_PERMISO = 3;

/** ¿Toca procesarla ahora? */
export function lista(tarea: TareaCola, ahora: number): boolean {
  return tarea.estado === "pendiente" && tarea.proximoIntento <= ahora;
}

/** De esta cuenta y de esta clínica: otra cuenta que use el mismo dispositivo no procesa ni ve lo ajeno. */
export function esDeEstaCuenta(tarea: TareaCola, clinicUid: string | null | undefined, uid: string | null | undefined): boolean {
  return !!clinicUid && !!uid && tarea.clinicUid === clinicUid && tarea.uid === uid;
}

export type ResumenDeCola = {
  devolucionesPendientes: number;
  devolucionesRechazadas: number;
  devolucionesConfirmadas: number;
  fotosPendientes: number;
  fotosRechazadas: number;
  /** Lo que sigue sin llegar al servidor (pendiente), para avisar al cerrar sesión. */
  sinEnviar: number;
  /** Algo que pide atención de una persona (rechazada o recién confirmada). */
  requiereAtencion: boolean;
};

export function resumirCola(tareas: TareaCola[]): ResumenDeCola {
  const r: ResumenDeCola = {
    devolucionesPendientes: 0,
    devolucionesRechazadas: 0,
    devolucionesConfirmadas: 0,
    fotosPendientes: 0,
    fotosRechazadas: 0,
    sinEnviar: 0,
    requiereAtencion: false,
  };
  for (const t of tareas) {
    if (t.tipo === "devolucion") {
      if (t.estado === "pendiente") r.devolucionesPendientes++;
      else if (t.estado === "rechazada") r.devolucionesRechazadas++;
      else r.devolucionesConfirmadas++;
    } else if (t.estado === "pendiente") r.fotosPendientes++;
    else r.fotosRechazadas++;
  }
  r.sinEnviar = r.devolucionesPendientes + r.fotosPendientes;
  r.requiereAtencion = r.devolucionesRechazadas + r.devolucionesConfirmadas + r.fotosRechazadas > 0;
  return r;
}

/** Devoluciones guardadas pero aún sin confirmar, vistas como si ya estuvieran completadas: así el diálogo no deja
 * devolver dos veces el mismo dinero desde este dispositivo mientras la primera espera conexión. Solo para calcular lo
 * disponible; nunca se guardan. Las rechazadas no cuentan (esa devolución no ocurrió). */
export function devolucionesPendientesComoCompletadas(tareas: TareaCola[], patientId: string): DevolucionPago[] {
  return tareas
    .filter((t): t is TareaDevolucion => t.tipo === "devolucion" && t.estado === "pendiente" && t.patientId === patientId)
    .map((t) => construirDevolucion(t.input, t.devolucionId, new Date(t.creadoEn).toISOString(), t.uid));
}

/** Etiqueta corta de lo que espera, para el aviso de arriba y el de cerrar sesión. */
export function textoDePendientes(r: Pick<ResumenDeCola, "devolucionesPendientes" | "fotosPendientes">): string {
  const partes: string[] = [];
  if (r.devolucionesPendientes > 0) {
    partes.push(`${r.devolucionesPendientes} ${r.devolucionesPendientes === 1 ? "devolución por confirmar" : "devoluciones por confirmar"}`);
  }
  if (r.fotosPendientes > 0) {
    partes.push(`${r.fotosPendientes} ${r.fotosPendientes === 1 ? "foto por subir" : "fotos por subir"}`);
  }
  return partes.join(" · ");
}

/** Une las fotos del expediente con las que esperan conexión en este dispositivo (solo para MOSTRARLAS: nunca se
 * guardan así, porque su dirección es local). `urlLocal` da una dirección para ver el archivo guardado aquí. */
export type FotoVisible = FotoPaciente & { pendiente?: boolean };
export type FotosVisibles = {
  perfil?: FotoVisible | null;
  ineFrente?: FotoVisible | null;
  ineReverso?: FotoVisible | null;
  extraorales: FotoVisible[];
  intraorales: FotoVisible[];
  radiografias?: FotoVisible[];
  documentos?: FotoVisible[];
  notasEvolucion?: FotoVisible[];
};

export function mezclarFotosPendientes(
  fotos: FotosVisibles,
  tareas: TareaCola[],
  patientId: string,
  urlLocal: (tarea: TareaFoto) => string
): FotosVisibles {
  const pendientes = tareas.filter(
    (t): t is TareaFoto => t.tipo === "foto" && t.patientId === patientId && t.estado === "pendiente"
  );
  if (pendientes.length === 0) return fotos;
  const mezcla: FotosVisibles = { ...fotos };
  for (const t of pendientes.slice().sort((a, b) => a.creadoEn - b.creadoEn)) {
    const visible: FotoVisible = { ...t.registro, url: urlLocal(t), pendiente: true };
    if (esCampoDeUnaFoto(t.campo)) {
      (mezcla as Record<string, unknown>)[t.campo] = visible;
    } else {
      const campo = t.campo as "extraorales" | "intraorales" | "radiografias" | "documentos" | "notasEvolucion";
      const actual = (mezcla[campo] ?? []) as FotoVisible[];
      if (!actual.some((f) => f.id === visible.id)) (mezcla as Record<string, unknown>)[campo] = [...actual, visible];
    }
  }
  return mezcla;
}
