/** Qué se borra del dispositivo al cerrar sesión, y cuándo (modo sin conexión, fase 5). Solo lógica, sin tocar nada.
 *
 * El modo sin conexión deja en el dispositivo datos de pacientes: la caché de Firestore (IndexedDB), la membresía
 * recordada (rol y clínica) y la cola de pendientes. En un equipo compartido (recepción, una computadora prestada)
 * eso no debe sobrevivir al cierre de sesión… salvo que borrarlo destruya trabajo que todavía no llegó al servidor:
 * la caché de Firestore guarda también las escrituras pendientes de enviar.
 *
 * Regla: se limpia SOLO si no hay nada por enviar. Si al cerrar sesión quedan cambios sin sincronizar (de esta cuenta),
 * se deja una marca `mo:pendientes-al-salir:<uid>` y, mientras exista la marca de cualquier cuenta, ninguna otra
 * sesión borra la caché (el SDK no dice de quién es cada escritura pendiente, y limpiar la destruiría). La marca la
 * quita su dueña cuando vuelve a entrar y todo se envió. */

export const PREFIJO_MARCA_PENDIENTES = "mo:pendientes-al-salir:";
const PREFIJO_PRECARGA = "mo:precarga:";

export function claveMarcaPendientes(uid: string): string {
  return `${PREFIJO_MARCA_PENDIENTES}${uid}`;
}

/** Cuentas que se fueron dejando cambios sin enviar en este dispositivo, a partir de la lista de claves de localStorage. */
export function uidsConMarcaDePendientes(claves: readonly string[]): string[] {
  return claves.filter((c) => c.startsWith(PREFIJO_MARCA_PENDIENTES)).map((c) => c.slice(PREFIJO_MARCA_PENDIENTES.length)).filter(Boolean);
}

export type RazonDeNoLimpiar = "escrituras" | "cola" | "otra-cuenta";

export type DecisionDeLimpieza = { limpiar: true } | { limpiar: false; razon: RazonDeNoLimpiar };

export function decidirLimpieza(entrada: {
  uid: string;
  /** Firestore tiene escrituras que aún no confirma el servidor (cualquier cuenta que haya usado este dispositivo). */
  escriturasPendientes: boolean;
  /** Tareas de la cola de esta cuenta que siguen sin enviarse (devoluciones por confirmar, fotos por subir). */
  tareasSinEnviar: number;
  /** Claves de localStorage presentes (para encontrar marcas de otras cuentas). */
  clavesDeAlmacenamiento: readonly string[];
}): DecisionDeLimpieza {
  if (entrada.escriturasPendientes) return { limpiar: false, razon: "escrituras" };
  if (entrada.tareasSinEnviar > 0) return { limpiar: false, razon: "cola" };
  const otras = uidsConMarcaDePendientes(entrada.clavesDeAlmacenamiento).filter((u) => u !== entrada.uid);
  if (otras.length > 0) return { limpiar: false, razon: "otra-cuenta" };
  return { limpiar: true };
}

/** Claves de localStorage que se quitan al limpiar: lo que identifica a esta cuenta y su clínica en el dispositivo.
 * Las preferencias (tema, lado de la navegación, tutorial) no son datos de pacientes y se conservan. Los borradores
 * de presupuesto tampoco se tocan: son trabajo sin terminar y no llevan nombres. */
export function clavesPorBorrarAlSalir(claves: readonly string[], uid: string): string[] {
  const propias = new Set([`mo_membresias_${uid}`, `mo_clinica_activa_${uid}`, claveMarcaPendientes(uid)]);
  // La marca de "ya se precargaron los expedientes" se quita junto con la caché: si no, la próxima sesión creería
  // que la precarga está al día cuando la caché ya está vacía.
  return claves.filter((c) => propias.has(c) || c.startsWith(PREFIJO_PRECARGA));
}

/** Texto para quien llega a la pantalla de entrada y encuentra cambios sin enviar de una sesión anterior. */
export const AVISO_PENDIENTES_EN_DISPOSITIVO =
  "En este dispositivo quedaron cambios sin enviar de una sesión anterior, junto con los datos de pacientes que los acompañan. Entra con la misma cuenta y con conexión para que se envíen; después se borran del dispositivo al cerrar sesión.";
