/** Código general de la clínica (y su QR / liga): sirve para IDENTIFICAR la clínica e iniciar una SOLICITUD. Nunca
 * da acceso por sí solo: la persona queda "pendiente" hasta que un administrador la aprueba y le elige un rol.
 * Aquí vive la parte pura (generar, normalizar, decidir); la escritura la hace /api/clinicas/solicitar-union con el
 * Admin SDK, porque ninguna regla de Firestore deja que alguien se cree a sí mismo una membresía pendiente. */

/** Sin 0/O ni 1/I/L: el código se dicta por teléfono o se copia de un papel. */
export const ALFABETO_CODIGO_UNION = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LARGO_CODIGO_UNION = 8;

/** 8 caracteres al azar. `aleatorios` solo se pasa en pruebas; en uso real sale de crypto. */
export function generarCodigoUnion(aleatorios?: Uint8Array): string {
  const bytes = aleatorios ?? crypto.getRandomValues(new Uint8Array(LARGO_CODIGO_UNION));
  let codigo = "";
  for (let i = 0; i < LARGO_CODIGO_UNION; i += 1) {
    codigo += ALFABETO_CODIGO_UNION[bytes[i] % ALFABETO_CODIGO_UNION.length];
  }
  return codigo;
}

/** Acepta mayúsculas o minúsculas, con o sin guion o espacios. Devuelve null si no tiene la forma de un código. */
export function normalizarCodigoUnion(entrada: unknown): string | null {
  if (typeof entrada !== "string") return null;
  const limpio = entrada.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (limpio.length !== LARGO_CODIGO_UNION) return null;
  for (const c of limpio) if (!ALFABETO_CODIGO_UNION.includes(c)) return null;
  return limpio;
}

/** "ABCD-EFGH" para mostrarlo. */
export function formatearCodigoUnion(codigo: string): string {
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

/** Liga que abre MO con el código ya escrito (es lo que lleva el QR). */
export function enlaceDeUnion(origen: string, codigo: string): string {
  return `${origen.replace(/\/$/, "")}/?unirse=${codigo}`;
}

/** Lee el código de la liga (`?unirse=...`), o null si no hay o no es válido. */
export function codigoDeLaLiga(busqueda: string): string | null {
  return normalizarCodigoUnion(new URLSearchParams(busqueda).get("unirse"));
}

export type DecisionSolicitudUnion = "crear" | "ya_activo" | "ya_pendiente" | "reabrir";

/** Qué hacer cuando alguien manda el código, según el registro que ya tenga en esa clínica.
 * - Sin registro: se crea la solicitud pendiente.
 * - Ya es integrante activo: no se toca nada.
 * - Ya había solicitado: no se duplica.
 * - Estaba desactivado: vuelve a quedar pendiente (el código NO lo reactiva; decide un administrador). */
export function decidirSolicitudUnion(existente: { status?: string } | null): DecisionSolicitudUnion {
  if (!existente) return "crear";
  if (existente.status === "active") return "ya_activo";
  if (existente.status === "pendiente") return "ya_pendiente";
  return "reabrir";
}
