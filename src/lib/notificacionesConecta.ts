/** Avisos dentro de MO para las interconsultas (solicitudes de acceso) — la «campana» del encabezado.
 *
 * Genéricos a propósito: nunca guardan ni muestran nombres de pacientes, diagnósticos ni datos clínicos. Solo dicen
 * QUÉ pasó (por el tipo) y a qué caso/solicitud llevan (ids). El texto sale del tipo, no se guarda en el documento.
 *
 * Viven en la ruta personal `users/{uid}/preferenciasConecta/avisos/notificaciones/{id}`: las reglas de Firestore ya
 * dejan esa ruta solo a su dueño (ni el equipo de su clínica la ve), así que no hizo falta una regla nueva. Las crea el
 * servidor; el cliente solo las lee y pide marcarlas como leídas. Función pura: sin Firebase. */

export type TipoNotificacionConecta = "acceso_solicitado" | "acceso_aprobado" | "acceso_rechazado";

export type NotificacionConecta = {
  id: string;
  tipo: TipoNotificacionConecta;
  interconsultaId: string;
  solicitudId: string;
  creadoEl: string;
  leida: boolean;
  leidaEl?: string;
};

/** Ruta de la bandeja de avisos de una cuenta (siempre la persona, nunca la clínica). */
export function rutaNotificaciones(uid: string): string {
  return `users/${uid}/preferenciasConecta/avisos/notificaciones`;
}

/** Id fijo por tipo y solicitud: repetir la solicitud o reabrir el enlace nunca duplica el aviso. */
export function idNotificacion(tipo: TipoNotificacionConecta, solicitudId: string): string {
  return `${tipo}_${solicitudId}`;
}

export const TEXTO_NOTIFICACION: Record<TipoNotificacionConecta, string> = {
  acceso_solicitado: "Tienes una solicitud de acceso a una interconsulta",
  acceso_aprobado: "Tu acceso fue aprobado",
  acceso_rechazado: "Tu solicitud de acceso no fue aprobada",
};

export const ACCION_NOTIFICACION: Record<TipoNotificacionConecta, string> = {
  acceso_solicitado: "Revisar solicitud",
  acceso_aprobado: "Abrir interconsulta",
  acceso_rechazado: "Entendido",
};

export function sinLeer(notificaciones: Pick<NotificacionConecta, "leida">[]): number {
  return notificaciones.filter((n) => !n.leida).length;
}

/** Más recientes primero; empate por id para que el orden sea estable. */
export function ordenarNotificaciones<T extends Pick<NotificacionConecta, "creadoEl" | "id">>(lista: T[]): T[] {
  return [...lista].sort((a, b) => b.creadoEl.localeCompare(a.creadoEl) || a.id.localeCompare(b.id));
}

/** Liga que abre una interconsulta directo en MO (`/?conecta=ID`): devuelve el id si la liga lo trae y tiene forma de id
 * de Firestore, o null. Solo lleva a la pantalla; ver el caso sigue dependiendo de ser participante. */
export function interconsultaDeLaLiga(busqueda: string): string | null {
  const id = new URLSearchParams(busqueda).get("conecta");
  return id && /^[A-Za-z0-9_-]{6,60}$/.test(id) ? id : null;
}

/** El aviso de «tienes una solicitud» deja de pedir decisión cuando la solicitud ya no está pendiente. */
export function requiereDecision(tipo: TipoNotificacionConecta, estadoSolicitud: string | undefined): boolean {
  return tipo === "acceso_solicitado" && estadoSolicitud === "pendiente";
}
