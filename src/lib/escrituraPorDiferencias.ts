/**
 * Escribir solo lo que ESTE dispositivo cambió, no el documento completo.
 *
 * POR QUÉ
 *
 * Con varios dispositivos sobre la misma clínica (recepción en un celular, el
 * consultorio en una computadora, dos pestañas), cada uno guarda lo que tiene
 * en memoria. Si un documento se manda completo, el segundo en guardar pisa lo
 * que el primero cambió aunque hayan tocado cosas distintas: el celular marca
 * una cita como "Confirmada" mientras la computadora cambia su nota, y la
 * computadora —que todavía tenía el estado viejo— devuelve la cita a
 * "Pendiente". Lo mismo pasa con los resúmenes (`saldosPendientes`, etc.):
 * escribir el mapa entero reescribe también las entradas de pacientes que ese
 * dispositivo ni tocó, con los valores que tenía de hace rato.
 *
 * Aquí solo se calcula QUÉ CAMBIÓ entre lo que el dispositivo tenía y lo que
 * quiere guardar. Lo demás no se manda, así que no se puede pisar.
 *
 * Es lógica pura (sin Firestore) para poder probarla a fondo.
 */

/** Compara por contenido (no por referencia) — mismo criterio que ya usaba la
 * app para decidir si un registro cambió. `undefined` y "ausente" son lo mismo:
 * Firestore no guarda `undefined`. */
export function sonIguales(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export type CambiosDeCampos = {
  /** Campos de primer nivel con valor nuevo (se reemplazan completos). */
  poner: Record<string, unknown>;
  /** Campos de primer nivel que el dispositivo quitó. */
  quitar: string[];
};

/** Qué campos de primer nivel cambiaron de `antes` a `despues`. */
export function cambiosDeCampos(antes: Record<string, unknown>, despues: Record<string, unknown>): CambiosDeCampos {
  const poner: Record<string, unknown> = {};
  const quitar: string[] = [];
  for (const clave of Object.keys(despues)) {
    const nuevo = despues[clave];
    if (nuevo === undefined) continue;
    if (!(clave in antes) || !sonIguales(antes[clave], nuevo)) poner[clave] = nuevo;
  }
  for (const clave of Object.keys(antes)) {
    if (antes[clave] !== undefined && despues[clave] === undefined) quitar.push(clave);
  }
  return { poner, quitar };
}

export function hayCambios(c: CambiosDeCampos): boolean {
  return Object.keys(c.poner).length > 0 || c.quitar.length > 0;
}

/**
 * Qué escribir en un documento de `config/` (con `setDoc(..., { merge: true })`).
 *
 * - Documentos normales: solo los campos de primer nivel que cambiaron.
 * - Documentos que son un mapa de entradas por paciente/orden/presupuesto
 *   (`clavesMapa`): dentro del mapa, solo las entradas que cambiaron, y las
 *   que desaparecieron se mandan como baja (`baja()` → `deleteField()`), porque
 *   `merge: true` nunca borra por omisión.
 *
 * Devuelve `null` si no hay nada que escribir.
 */
export function cargaDeDocumentoConfig(
  nombre: string,
  antes: Record<string, unknown>,
  despues: Record<string, unknown>,
  clavesMapa: Record<string, string>,
  baja: () => unknown
): Record<string, unknown> | null {
  const claveMapa = clavesMapa[nombre];
  const { poner } = cambiosDeCampos(antes, despues);
  const carga: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(poner)) {
    if (clave !== claveMapa) carga[clave] = valor;
  }

  if (claveMapa) {
    const mapaAntes = (antes[claveMapa] ?? {}) as Record<string, unknown>;
    const mapaDespues = despues[claveMapa] as Record<string, unknown> | undefined;
    if (mapaDespues && typeof mapaDespues === "object") {
      const entradas: Record<string, unknown> = {};
      for (const [id, entrada] of Object.entries(mapaDespues)) {
        if (entrada === undefined) continue;
        if (!(id in mapaAntes) || !sonIguales(mapaAntes[id], entrada)) entradas[id] = entrada;
      }
      for (const id of Object.keys(mapaAntes)) {
        if (!(id in mapaDespues)) entradas[id] = baja();
      }
      if (Object.keys(entradas).length > 0) carga[claveMapa] = entradas;
    }
  }

  return Object.keys(carga).length > 0 ? carga : null;
}

/**
 * Argumentos para `updateDoc(ref, ...)` de un registro que ya existía, con
 * solo los campos que cambiaron. Pares `[ruta, valor]` donde la ruta es el
 * nombre del campo tal cual (no se parte por puntos).
 */
export function paresDeActualizacion(
  antes: Record<string, unknown>,
  despues: Record<string, unknown>,
  baja: () => unknown
): Array<[string, unknown]> {
  const { poner, quitar } = cambiosDeCampos(antes, despues);
  return [...Object.entries(poner), ...quitar.map((k): [string, unknown] => [k, baja()])];
}
