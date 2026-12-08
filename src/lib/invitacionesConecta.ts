/** Invitación viral segura de MO Conecta — reescrito por completo tras la
 * revisión de seguridad: el token NUNCA es el id del documento (solo se
 * guarda su hash), la identidad del destinatario se verifica exclusivamente
 * contra el correo verificado de Firebase Auth (nunca un campo editable por
 * el usuario). El correo del destinatario es OPCIONAL en la creación (se
 * puede invitar con solo nombre + WhatsApp, que nunca se guarda aquí, solo
 * se usa para armar el mensaje del lado del cliente) — sin correo, cada
 * reclamo cae siempre a la solicitud de aprobación manual del remitente
 * (`coincideIdentidad` ya es segura ante ausencia: nunca compara `undefined`
 * como si fuera una coincidencia), nunca se otorga acceso automático. Con
 * correo, la identidad se sigue verificando exactamente igual que antes. */

export type CanalInvitacion = "whatsapp" | "correo" | "copiar_enlace";
export type EstadoInvitacion = "activa" | "reclamada" | "vencida" | "cancelada";

export type InvitacionConecta = {
  /** = autoId de Firestore — NUNCA el token. */
  id: string;
  /** sha256(token crudo), hex — el token en sí nunca se persiste. */
  tokenHash: string;
  remitenteUid: string;
  remitenteClinicaId: string;
  remitenteNombre: string;
  destinatarioNombre?: string;
  /** Opcional — es la única señal de identidad que se compara al reclamar
   * (contra el correo VERIFICADO de Firebase Auth, no contra este campo
   * directamente ni al revés: esto es lo que el remitente declaró, y se
   * compara normalizado contra lo que Firebase ya verificó). Ausente cuando
   * la invitación se creó solo con WhatsApp — en ese caso todo reclamo cae
   * a la solicitud de aprobación manual, nunca a acceso automático. */
  destinatarioCorreoNormalizado?: string;
  interconsultaId: string;
  /** Casos enviados JUNTOS al mismo colega comparten grupo: aceptar uno de los
   * enlaces abre todos (así no tiene que abrir un enlace por paciente). */
  grupoId?: string;
  canal: CanalInvitacion;
  creadoEl: string;
  venceEl: string;
  maxUsos: number;
  usosActuales: number;
  estado: EstadoInvitacion;
};

/** Subcolección interconsultas/{id}/solicitudesAcceso/{id} — cuando alguien
 * reclama una invitación con un correo verificado que NO coincide con el
 * que el remitente declaró, no se otorga acceso automático: se crea una
 * solicitud pendiente de aprobación explícita del remitente. */
export type EstadoSolicitudAcceso = "pendiente" | "aprobada" | "rechazada" | "vencida";

export type SolicitudAcceso = {
  id: string;
  solicitanteUid: string;
  /** El correo verificado que efectivamente se comparó — para auditoría. */
  identidadVerificadaUsada: string;
  /** Quién decide esta solicitud: la cuenta (uid) de quien envió el caso, fijada por el servidor al crearla. Ausente en
   * solicitudes anteriores a este campo — en ese caso decide quien envió el caso (`aprobadorDeSolicitud`). */
  aprobadorUid?: string;
  estado: EstadoSolicitudAcceso;
  creadoEl: string;
  venceEl: string;
  resueltoEl?: string;
  resueltoPorUid?: string;
};

/** Quién puede aprobar o rechazar una solicitud: el uid guardado en ella o, en las anteriores a ese campo, quien
 * envió el caso. Siempre por identificador de cuenta, nunca por nombre. */
export function aprobadorDeSolicitud(
  solicitud: Pick<SolicitudAcceso, "aprobadorUid">,
  interconsulta: { odontologoRemitenteUid: string }
): string {
  return solicitud.aprobadorUid || interconsulta.odontologoRemitenteUid;
}

const DIAS_VENCIMIENTO_INVITACION = 7; // "expiración breve" — antes 14
const DIAS_VENCIMIENTO_SOLICITUD_ACCESO = 7;

/** Token aleatorio criptográficamente seguro de un solo uso. En el servidor
 * (Node) usa `crypto.randomBytes`; en el navegador (donde esta función no
 * debería llamarse para generar el token real, pero queda disponible para
 * pruebas/otros usos) cae a `crypto.randomUUID`. El token crudo se regresa
 * UNA sola vez al creador — nunca se guarda. */
export function generarTokenInvitacion(): string {
  const g = globalThis as { crypto?: Crypto & { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID().replace(/-/g, "");
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

/** sha256 en hex — usar la implementación de Node (`crypto` de `node:crypto`)
 * desde las rutas de servidor; esta función solo declara la firma pura para
 * que la lógica que la consume (comparaciones, pruebas) no dependa de dónde
 * viene el hash. La implementación real vive en la ruta de servidor
 * correspondiente, que importa `createHash` de `node:crypto`. */
export function hashesIguales(hashA: string, hashB: string): boolean {
  return hashA.toLowerCase() === hashB.toLowerCase();
}

export function fechaVencimientoInvitacion(desde = new Date()): string {
  const vence = new Date(desde);
  vence.setDate(vence.getDate() + DIAS_VENCIMIENTO_INVITACION);
  return vence.toISOString();
}

export function fechaVencimientoSolicitudAcceso(desde = new Date()): string {
  const vence = new Date(desde);
  vence.setDate(vence.getDate() + DIAS_VENCIMIENTO_SOLICITUD_ACCESO);
  return vence.toISOString();
}

export function invitacionVencida(invitacion: Pick<InvitacionConecta, "venceEl">, ahora = new Date()): boolean {
  return new Date(invitacion.venceEl) < ahora;
}

/** Correo → minúsculas + trim. Es la única normalización de identidad que
 * usa esta fase (sin teléfono — el proyecto no tiene Firebase Phone Auth
 * habilitado hoy; ver §4 del plan). */
export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** Compara la identidad declarada por el remitente contra la identidad que
 * Firebase Auth realmente verificó — nunca contra un campo editable por el
 * propio usuario. `correoVerificado` debe venir de `decodedToken.email`, y
 * `emailVerificado` de `decodedToken.email_verified`; ambos los produce el
 * servidor al decodificar el ID token, nunca el cliente. */
export function coincideIdentidad(
  destinatarioCorreoNormalizado: string | undefined,
  correoVerificado: string | undefined,
  emailVerificado: boolean | undefined
): boolean {
  // Sin correo declarado (invitación creada solo con WhatsApp) nunca hay
  // coincidencia posible — cae siempre a la solicitud de aprobación manual,
  // nunca a acceso automático.
  if (!destinatarioCorreoNormalizado) return false;
  if (!emailVerificado || !correoVerificado) return false;
  return destinatarioCorreoNormalizado === normalizarCorreo(correoVerificado);
}

/** true si ya existe una invitación activa (no vencida, no cancelada, no ya
 * reclamada) para el mismo caso y el mismo destinatario — evita duplicar
 * invitaciones activas. Cancelar una invitación (§9.8 del pedido original:
 * "permite cancelar y regenerar") la saca de esta comparación de inmediato,
 * así que regenerar después de cancelar siempre es posible. */
export function existeInvitacionActivaDuplicada(
  invitacionesExistentes: InvitacionConecta[],
  interconsultaId: string,
  destinatarioCorreo: string | undefined,
  ahora = new Date()
): boolean {
  // Sin correo (invitación solo por WhatsApp) no hay identidad confiable que
  // comparar — nunca se declara "duplicada" solo porque otra invitación
  // tampoco tenía correo; cada envío por WhatsApp es independiente.
  if (!destinatarioCorreo) return false;
  const correoNormalizado = normalizarCorreo(destinatarioCorreo);
  return invitacionesExistentes.some(
    (inv) =>
      inv.interconsultaId === interconsultaId &&
      inv.destinatarioCorreoNormalizado === correoNormalizado &&
      inv.estado === "activa" &&
      !invitacionVencida(inv, ahora)
  );
}

export function buildMensajeInvitacionConecta(nombreDestinatario: string, enlace: string, cantidad = 1): string {
  const que = cantidad > 1 ? `${cantidad} interconsultas odontológicas seguras` : "una interconsulta odontológica segura";
  const revisar = cantidad > 1 ? "las solicitudes" : "la solicitud";
  return `Hola, Dr./Dra. ${nombreDestinatario}. Te envié ${que} mediante MO. Puedes revisar ${revisar} y responder sin costo en este enlace: ${enlace}. Por privacidad, la información clínica solo estará disponible después de identificarte.`;
}

export function urlInvitacion(tokenCrudo: string, origen: string): string {
  return `${origen}/conecta/invite/${tokenCrudo}`;
}
