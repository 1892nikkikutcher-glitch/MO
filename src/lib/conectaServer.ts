/** Utilidades compartidas por las rutas de servidor de MO Conecta —
 * checks de afiliación/rol contra `clinicMembers` (la misma colección que ya
 * usa el resto de la app, doc id `{clinicId}_{uid}`) y helpers de fecha.
 * Nunca se usa desde el cliente. La parte sin dependencias de Firebase vive
 * en conectaServerPuro.ts (para poder probarla con Vitest puro) y se
 * reexporta aquí para que el resto del código no note la diferencia. */

import { dbAdmin } from "./firebaseAdmin";
import { evaluarRateLimit, type VentanaRateLimit } from "./rateLimitConecta";

export { ConectaError, nowISO, sinIndefinidos } from "./conectaServerPuro";

export async function esMiembroActivoDeClinica(uid: string, clinicaId: string): Promise<boolean> {
  const snap = await dbAdmin.collection("clinicMembers").doc(`${clinicaId}_${uid}`).get();
  if (!snap.exists) return false;
  return (snap.data() as { status?: string }).status === "active";
}

export async function esAdminDeClinica(uid: string, clinicaId: string): Promise<boolean> {
  const snap = await dbAdmin.collection("clinicMembers").doc(`${clinicaId}_${uid}`).get();
  if (!snap.exists) return false;
  const data = snap.data() as { status?: string; role?: string };
  return data.status === "active" && data.role === "admin";
}

/** Misma política que las reglas de Firestore (`puedeCobrar`): el administrador activo, o un integrante activo del
 * equipo (nunca un especialista externo) al que el administrador le dio `permisoCobros`. Una baja o una membresía de
 * otra clínica no cuentan. */
export async function puedeCobrarEnClinica(uid: string, clinicaId: string): Promise<boolean> {
  const snap = await dbAdmin.collection("clinicMembers").doc(`${clinicaId}_${uid}`).get();
  if (!snap.exists) return false;
  const data = snap.data() as { status?: string; role?: string; permisoCobros?: boolean };
  if (data.status !== "active") return false;
  if (data.role === "admin") return true;
  return data.role !== "especialista" && data.permisoCobros === true;
}

/** Límite de tasa best-effort respaldado en Firestore (ver rateLimitConecta.ts
 * — no sustituye rate limiting real de borde/red). `clave` debe incluir el
 * nombre de la acción para no compartir ventana entre acciones distintas. */
export async function aplicarRateLimit(
  clave: string,
  limite: number,
  ventanaMinutos: number
): Promise<boolean> {
  const ref = dbAdmin.collection("rateLimitsConecta").doc(clave);
  const snap = await ref.get();
  const ventanaActual = snap.exists ? (snap.data() as VentanaRateLimit) : undefined;
  const { permitido, nuevaVentana } = evaluarRateLimit(ventanaActual, new Date(), limite, ventanaMinutos);
  await ref.set(nuevaVentana);
  return permitido;
}
