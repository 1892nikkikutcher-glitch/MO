"use client";

/** Cliente delgado para /api/conecta/* y /api/admin/conecta/* — mismo patrón
 * ya usado en PanelAdministrador.tsx (`llamarApi`): adjunta el ID token de
 * Firebase Auth de la sesión actual, nunca escribe Firestore directo. */

import { auth } from "./firebase";
import type { SeccionCompartible } from "./expedienteCompartido";
import type { CalendarioCompartidoDoc, OcupacionDeCalendario } from "./calendarioOcupacion";
import type { CategoriaArchivoInterconsulta, InterconsultaEstado, PrioridadInterconsulta, TipoInterconsulta } from "./moConecta";

/** Cuando la ruta rechaza el body por Zod, `detalles.fieldErrors` trae el
 * motivo exacto por campo (ej. `{ modalidadAtencion: ["Invalid enum value..."] }`)
 * — sin esto, el clínico solo veía "Datos de perfil inválidos." sin saber
 * cuál campo corregir ni por qué. */
function mensajeDeError(data: { error?: string; detalles?: { fieldErrors?: Record<string, string[]> } }): string {
  const base = data.error || "Ocurrió un error.";
  const fieldErrors = data.detalles?.fieldErrors;
  if (!fieldErrors) return base;
  const detalle = Object.entries(fieldErrors)
    .filter(([, mensajes]) => Array.isArray(mensajes) && mensajes.length > 0)
    .map(([campo, mensajes]) => `${campo}: ${mensajes.join(", ")}`)
    .join(" · ");
  return detalle ? `${base} (${detalle})` : base;
}

async function llamarApi(path: string, options: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      Authorization: `Bearer ${token ?? ""}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(mensajeDeError(data));
  return data;
}

export function crearPerfilProfesionalApi(body: Record<string, unknown>) {
  return llamarApi("/api/conecta/perfiles", { method: "POST", body: JSON.stringify(body) });
}

export function editarPerfilProfesionalApi(uid: string, body: Record<string, unknown>) {
  return llamarApi(`/api/conecta/perfiles/${uid}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function subirEvidenciaVerificacionApi(uid: string, original: File) {
  const archivo = await prepararArchivoParaSubir(original);
  const { storagePath } = await llamarApi(`/api/conecta/perfiles/${uid}/evidencia-verificacion`, {
    method: "POST",
    body: JSON.stringify({ mimeType: archivo.type }),
  });
  const contenidoBase64 = await archivoABase64(archivo);
  return llamarApi(`/api/conecta/perfiles/${uid}/evidencia-verificacion`, {
    method: "PATCH",
    body: JSON.stringify({ storagePath, mimeType: archivo.type, contenidoBase64 }),
  });
}

export function solicitarAfiliacionApi(clinicaId: string) {
  return llamarApi("/api/conecta/afiliaciones", { method: "POST", body: JSON.stringify({ clinicaId }) });
}

export function resolverAfiliacionApi(id: string, accion: "aceptar" | "rechazar" | "revocar") {
  return llamarApi(`/api/conecta/afiliaciones/${id}`, { method: "PATCH", body: JSON.stringify({ accion }) });
}

export type CrearInterconsultaBody = {
  clinicaRemitenteId: string;
  pacienteId: string;
  especialidadSolicitada?: string;
  motivo?: string;
  preguntaClinica?: string;
  prioridad: PrioridadInterconsulta;
  tipoInterconsulta: TipoInterconsulta;
  antecedentesAlertas?: string;
  destinatarioUid?: string;
  destinatarioClinicaId?: string;
  informacionMinima?: string;
  seccionesCompartidas?: SeccionCompartible[];
  consentimiento: {
    destinatarioTipo: "odontologo_registrado" | "clinica" | "invitacion";
    destinatarioId?: string;
    finalidad: string;
    informacionCompartida: string[];
  };
};

export function crearInterconsultaApi(body: CrearInterconsultaBody) {
  return llamarApi("/api/conecta/interconsultas", { method: "POST", body: JSON.stringify(body) });
}

export function transicionarEstadoApi(interconsultaId: string, siguiente: InterconsultaEstado, nota?: string) {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/estado`, {
    method: "PATCH",
    body: JSON.stringify({ siguiente, nota }),
  });
}

export function crearMensajeApi(interconsultaId: string, contenido: string) {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/mensajes`, {
    method: "POST",
    body: JSON.stringify({ contenido }),
  });
}

export type ContrarreferenciaBody = {
  resumenAtencion: string;
  hallazgosRelevantes?: string;
  procedimientoRealizado?: string;
  estadoActual: string;
  recomendaciones?: string;
  proximaRevision?: string;
  devolverAlRemitente: boolean;
  esBorrador: boolean;
};

export function registrarContrarreferenciaApi(interconsultaId: string, body: ContrarreferenciaBody) {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/contrarreferencia`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Activa o desactiva compartir el expediente del paciente con el colega de este caso. */
export function compartirExpedienteApi(
  interconsultaId: string,
  body: { activo: boolean; secciones?: SeccionCompartible[]; consentimientoPaciente?: boolean }
) {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/compartir`, { method: "POST", body: JSON.stringify(body) });
}

/** Pide al servidor revisar el expediente compartido y ponerlo al día (lo limita él mismo). */
export function refrescarExpedienteApi(interconsultaId: string): Promise<{ actualizado: boolean }> {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/refrescar-expediente`, { method: "POST" });
}

export function revocarAccesoApi(interconsultaId: string, uidARevocar: string, motivo?: string) {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/revocar-acceso`, {
    method: "POST",
    body: JSON.stringify({ uidARevocar, motivo }),
  });
}

export function resolverSolicitudAccesoApi(interconsultaId: string, solicitudId: string, accion: "aprobar" | "rechazar") {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/solicitudes-acceso/${solicitudId}`, {
    method: "PATCH",
    body: JSON.stringify({ accion }),
  });
}

export type DetalleSolicitudAccesoApi = {
  id: string;
  interconsultaId: string;
  estado: "pendiente" | "aprobada" | "rechazada" | "vencida";
  creadoEl: string;
  resueltoEl: string | null;
  solicitanteNombre: string | null;
  solicitanteCorreo: string;
  puedeDecidir: boolean;
};

/** Quién pidió acceso (nombre y correo verificado) y en qué estado está la solicitud. Sin datos clínicos. */
export function detalleSolicitudAccesoApi(interconsultaId: string, solicitudId: string): Promise<DetalleSolicitudAccesoApi> {
  return llamarApi(`/api/conecta/interconsultas/${interconsultaId}/solicitudes-acceso/${solicitudId}`);
}

export function marcarNotificacionLeidaApi(id: string) {
  return llamarApi(`/api/conecta/notificaciones/${id}/leida`, { method: "POST" });
}

export type EstadoInvitacionParaCuentaApi = {
  estado: "ninguna" | "pendiente" | "aprobada" | "rechazada";
  interconsultaId: string | null;
  abiertos: number;
  pendientes: number;
  total: number;
};

/** Qué pasó con esta cuenta y este enlace de invitación (no pide ni cambia nada). */
export function estadoInvitacionApi(token: string): Promise<EstadoInvitacionParaCuentaApi> {
  return llamarApi(`/api/conecta/invitaciones/${token}/estado`);
}

function archivoABase64(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = lector.result as string;
      resolve(resultado.split(",")[1] ?? "");
    };
    lector.onerror = () => reject(new Error("No se pudo leer el archivo."));
    lector.readAsDataURL(archivo);
  });
}

/** Vercel rechaza peticiones de más de ~4.5 MB y el archivo viaja en base64 (un tercio más grande): arriba de
 * este peso la subida fallaba con un error genérico. */
const PESO_MAXIMO_SUBIDA_BYTES = 3 * 1024 * 1024;

function cargarImagen(archivo: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

/** Deja el archivo en un peso que el servidor acepta: una imagen grande se reduce (JPEG, lado mayor de
 * hasta 2400 px, sin perder lo que importa para ver una radiografía o una foto clínica); un PDF muy pesado
 * se rechaza con un mensaje claro porque no se puede reducir aquí. */
async function prepararArchivoParaSubir(archivo: File): Promise<File> {
  if (archivo.size <= PESO_MAXIMO_SUBIDA_BYTES) return archivo;
  if (archivo.type === "application/pdf") {
    throw new Error("El PDF pesa más de 3 MB. Redúcelo o súbelo como imagen.");
  }
  if (archivo.type !== "image/jpeg" && archivo.type !== "image/png") return archivo;
  const img = await cargarImagen(archivo);
  let lado = Math.min(2400, Math.max(img.naturalWidth, img.naturalHeight));
  for (let intento = 0; intento < 6; intento++) {
    const escala = lado / Math.max(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob && blob.size <= PESO_MAXIMO_SUBIDA_BYTES) {
      return new File([blob], archivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    }
    lado = Math.round(lado * 0.8);
  }
  throw new Error("La imagen es demasiado pesada. Toma una foto de menor resolución e inténtalo de nuevo.");
}

export async function subirArchivoInterconsultaApi(
  interconsultaId: string,
  original: File,
  categoriaClinica: CategoriaArchivoInterconsulta
) {
  const archivo = await prepararArchivoParaSubir(original);
  const { storagePath, archivoId } = await llamarApi(`/api/conecta/interconsultas/${interconsultaId}/archivos`, {
    method: "POST",
    body: JSON.stringify({ mimeType: archivo.type }),
  });
  const contenidoBase64 = await archivoABase64(archivo);
  const { archivo: archivoGuardado } = await llamarApi(`/api/conecta/interconsultas/${interconsultaId}/archivos`, {
    method: "PATCH",
    body: JSON.stringify({
      archivoId,
      storagePath,
      mimeType: archivo.type,
      contenidoBase64,
      nombreOriginal: archivo.name,
      categoriaClinica,
    }),
  });
  return archivoGuardado;
}

/** Descarga un archivo de una interconsulta a través del proxy autenticado
 * (nunca una URL directa de Storage) y dispara la descarga en el navegador. */
export async function descargarArchivoInterconsultaApi(interconsultaId: string, archivoId: string, nombreSugerido: string) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`/api/conecta/interconsultas/${interconsultaId}/archivos/${archivoId}`, {
    headers: { Authorization: `Bearer ${token ?? ""}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "No se pudo descargar el archivo.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreSugerido;
  enlace.click();
  URL.revokeObjectURL(url);
}

export type CrearInvitacionBody = {
  interconsultaId: string;
  destinatarioNombre?: string;
  destinatarioCorreo?: string;
  /** Casos enviados juntos al mismo colega: un solo enlace abre todos. */
  grupoId?: string;
  canal: "whatsapp" | "correo" | "copiar_enlace";
  /** Mandarle además el enlace por correo (si se dio su correo y MO tiene correo activado). */
  avisarPorCorreo?: boolean;
};

export function crearInvitacionApi(body: CrearInvitacionBody) {
  return llamarApi("/api/conecta/invitaciones", { method: "POST", body: JSON.stringify(body) });
}

/** Reenvía un caso pendiente de aceptar: enlace nuevo con los mismos datos del colega (el anterior deja de servir). */
export function reenviarInvitacionApi(interconsultaId: string): Promise<{
  id: string;
  enlace: string;
  venceEl: string;
  destinatarioNombre: string | null;
  destinatarioCorreo: string | null;
}> {
  return llamarApi("/api/conecta/invitaciones/reenviar", { method: "POST", body: JSON.stringify({ interconsultaId }) });
}

import type { ResumenInvitacionDeCaso } from "./colegaDelCaso";

/** A quién se invitó en cada caso (solo invitaciones propias). */
export function invitacionesDeCasosApi(interconsultaIds: string[]): Promise<Record<string, ResumenInvitacionDeCaso>> {
  return llamarApi(`/api/conecta/invitaciones?ids=${encodeURIComponent(interconsultaIds.join(","))}`);
}

export function listarCalendariosApi(): Promise<{ mios: CalendarioCompartidoDoc[]; conmigo: CalendarioCompartidoDoc[] }> {
  return llamarApi("/api/conecta/calendarios");
}

export function compartirCalendarioApi(body: { clinicaId: string; recursoId: string; destinatarioUid: string }): Promise<{ calendario: CalendarioCompartidoDoc }> {
  return llamarApi("/api/conecta/calendarios", { method: "POST", body: JSON.stringify(body) });
}

export function invitarACalendarioApi(body: {
  clinicaId: string;
  recursoId: string;
  destinatarioNombre?: string;
  destinatarioCorreo?: string;
}): Promise<{ calendario: CalendarioCompartidoDoc; enlace: string }> {
  return llamarApi("/api/conecta/calendarios/invitar", { method: "POST", body: JSON.stringify(body) });
}

export function calendarioInvitacionPublicaApi(token: string) {
  return fetch(`/api/conecta/calendarios/invitacion/${token}`).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Invitación no encontrada.");
    return data;
  });
}

export async function reclamarCalendarioApi(token: string) {
  await renovarSesion();
  return llamarApi(`/api/conecta/calendarios/invitacion/${token}/reclamar`, { method: "POST" });
}

export function dejarDeCompartirCalendarioApi(id: string) {
  return llamarApi(`/api/conecta/calendarios/${id}`, { method: "DELETE" });
}

export function ocupacionCalendarioApi(id: string, desde: string, hasta: string): Promise<OcupacionDeCalendario> {
  return llamarApi(`/api/conecta/calendarios/${id}/ocupacion?desde=${desde}&hasta=${hasta}`);
}

export function obtenerInvitacionPublicaApi(token: string) {
  return fetch(`/api/conecta/invitaciones/${token}`).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Invitación no encontrada.");
    return data;
  });
}

/** Al verificar el correo, el ID token que el navegador ya tiene sigue diciendo
 * "correo sin verificar" hasta que se renueva (dura 1 hora): sin esto el
 * servidor rechazaba a quien acababa de verificar. Se renueva antes de reclamar. */
async function renovarSesion() {
  try {
    await auth.currentUser?.reload();
    await auth.currentUser?.getIdToken(true);
  } catch {
    // Si no se puede renovar, la llamada siguiente dirá qué falta.
  }
}

export async function reclamarInvitacionApi(token: string) {
  await renovarSesion();
  return llamarApi(`/api/conecta/invitaciones/${token}/reclamar`, { method: "POST" });
}

export function revocarConsentimientoApi(consentimientoId: string, motivo?: string) {
  return llamarApi(`/api/conecta/consentimientos/${consentimientoId}`, { method: "POST", body: JSON.stringify({ motivo }) });
}

export function registrarEventoApi(
  tipo: "professional_profile_created" | "professional_verification_requested" | "invite_shared" | "invite_page_viewed",
  detalle: { interconsultaId?: string; invitacionId?: string; fuenteAdquisicion?: string } = {}
) {
  return llamarApi("/api/conecta/eventos", { method: "POST", body: JSON.stringify({ tipo, ...detalle }) });
}

export function adminVerificarPerfilApi(
  uid: string,
  body: { accion: "verificar" | "rechazar" | "notas"; especialidadesVerificadas?: string[]; notasAdministrativas?: string }
) {
  return llamarApi(`/api/admin/conecta/perfiles/${uid}`, { method: "PATCH", body: JSON.stringify(body) });
}

export function adminOtorgarFundadoraApi(clinicId: string) {
  return llamarApi(`/api/admin/clinicas/${clinicId}`, { method: "PATCH", body: JSON.stringify({ accion: "otorgar-fundadora" }) });
}

/** Abre la evidencia de cédula en una pestaña nueva — se descarga como blob
 * autenticado (nunca una URL directa) y se le da una URL de objeto local
 * solo para que el navegador la muestre. */
export async function verEvidenciaVerificacionApi(uid: string): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`/api/admin/conecta/perfiles/${uid}/evidencia`, {
    headers: { Authorization: `Bearer ${token ?? ""}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "No se pudo abrir la evidencia.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
}
