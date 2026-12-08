/** Escritura (solo servidor) de los avisos de MO Conecta — ver notificacionesConecta.ts. */

import { dbAdmin } from "./firebaseAdmin";
import { ConectaError, nowISO } from "./conectaServer";
import {
  idNotificacion,
  rutaNotificaciones,
  type NotificacionConecta,
  type TipoNotificacionConecta,
} from "./notificacionesConecta";

export function refNotificacion(uid: string, id: string) {
  return dbAdmin.collection(rutaNotificaciones(uid)).doc(id);
}

/** Documento + referencia de un aviso nuevo, listos para escribirse dentro de una transacción o un batch. */
export function nuevaNotificacion(
  uidDestino: string,
  tipo: TipoNotificacionConecta,
  interconsultaId: string,
  solicitudId: string,
  ahora = nowISO()
): { ref: FirebaseFirestore.DocumentReference; datos: NotificacionConecta } {
  const id = idNotificacion(tipo, solicitudId);
  return {
    ref: refNotificacion(uidDestino, id),
    datos: { id, tipo, interconsultaId, solicitudId, creadoEl: ahora, leida: false },
  };
}

/** Marca un aviso como leído. Solo el dueño de la bandeja puede: la ruta incluye SU uid, así que nunca toca avisos
 * ajenos. Abrirlo no resuelve la solicitud (eso sigue pendiente hasta que se decida). */
export async function marcarNotificacionLeida(uid: string, id: string): Promise<void> {
  const ref = refNotificacion(uid, id);
  const snap = await ref.get();
  if (!snap.exists) throw new ConectaError(404, "No existe ese aviso.");
  if ((snap.data() as NotificacionConecta).leida) return;
  await ref.set({ leida: true, leidaEl: nowISO() }, { merge: true });
}
