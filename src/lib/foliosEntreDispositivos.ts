/**
 * Folios que no se repiten aunque varios dispositivos trabajen a la vez.
 *
 * RECETAS: el folio salía del contador `config/folioReceta` leído de la copia
 * en memoria de cada dispositivo. Dos doctores (o un dispositivo que acababa de
 * reconectarse) leían el mismo número y los dos recetaban con el mismo folio.
 * Ahora el folio es el MAYOR entre el contador, el último folio de la bitácora
 * de recetas (que ya trae lo de los demás dispositivos) y el último que este
 * mismo dispositivo consumió. El contador, además, avanza con un incremento
 * atómico del servidor (ver `consumirSiguienteFolioReceta` en el contexto).
 *
 * PRESUPUESTOS: el folio es un número de 4 cifras al azar. Con cientos de
 * presupuestos, repetir uno ya es probable aunque se trabaje desde un solo
 * aparato (paradoja del cumpleaños: con 100 folios, ~42 %). Ahora se evitan los
 * que la clínica ya usó; si ya no quedan de 4 cifras, se pasa a 5.
 */

/** El mayor folio que sea solo número (los folios con letras, como "F-123456", no cuentan). */
export function mayorFolioNumerico(folios: ReadonlyArray<string | null | undefined>): number {
  let mayor = 0;
  for (const f of folios) {
    const limpio = (f ?? "").trim();
    if (!/^\d{1,9}$/.test(limpio)) continue;
    const n = Number(limpio);
    if (n > mayor) mayor = n;
  }
  return mayor;
}

export function siguienteFolioReceta(entradas: { contador: number; folios: ReadonlyArray<string | null | undefined>; ultimoConsumido: number }): number {
  const base = Number.isFinite(entradas.contador) && entradas.contador >= 1 ? Math.floor(entradas.contador) : 1;
  return Math.max(base, mayorFolioNumerico(entradas.folios) + 1, entradas.ultimoConsumido + 1);
}

/** Folio de presupuesto de 4 cifras que la clínica aún no usó (5 cifras si se agotaron). */
export function generarFolioPresupuesto(usados: ReadonlySet<string>, azar: () => number = Math.random): string {
  for (let intento = 0; intento < 200; intento++) {
    const folio = String(Math.floor(1000 + azar() * 9000));
    if (!usados.has(folio)) return folio;
  }
  for (let intento = 0; intento < 200; intento++) {
    const folio = String(Math.floor(10000 + azar() * 90000));
    if (!usados.has(folio)) return folio;
  }
  return String(Math.floor(100000 + azar() * 900000));
}
