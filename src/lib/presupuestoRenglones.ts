/** Validación común de los renglones de un presupuesto — la usan Guardar, Imprimir y Enviar por WhatsApp,
 * para que ninguna de las tres salidas deje pasar algo que otra rechaza.
 *
 * Un renglón en $0 puede ser dos cosas muy distintas:
 *  - **Precio sin configurar**: el procedimiento del catálogo no tiene precio y nadie lo ha capturado. Bloquea.
 *  - **Cortesía autorizada**: alguien decidió a propósito no cobrarlo (marcada con `cortesia`, o un descuento del
 *    100 % sobre un precio real). Pasa, y se muestra como "Cortesía". */

import type { LineItem } from "./patientData";

/** Cortesía autorizada: marcada a propósito, o descuento del 100 % sobre un precio real.
 * Un descuento del 100 % sobre un precio de $0 NO es cortesía: nunca hubo precio que regalar. */
export function esCortesia(item: Pick<LineItem, "price" | "descuentoPct" | "precioUnitario" | "cortesia">): boolean {
  if (item.price !== 0) return false;
  if (item.cortesia === true) return true;
  return (item.descuentoPct ?? 0) >= 100 && item.precioUnitario !== 0;
}

/** Renglón en $0 que no es una cortesía: falta capturar su precio. */
export function renglonSinPrecio(item: Pick<LineItem, "price" | "descuentoPct" | "precioUnitario" | "cortesia">): boolean {
  return item.price === 0 && !esCortesia(item);
}

export type ValidacionDescuento = { ok: true; valor: number } | { ok: false; mensaje: string };

/** Descuento capturado como texto: vacío = 0 %. Fuera de 0–100 % (o no numérico) NO se corrige a escondidas:
 * es un error que el campo muestra, para que la vista previa, Aplicar y el renglón guardado usen la misma regla. */
export function validarDescuentoPct(texto: string): ValidacionDescuento {
  const limpio = texto.trim();
  if (limpio === "") return { ok: true, valor: 0 };
  const valor = Number(limpio);
  if (!Number.isFinite(valor)) return { ok: false, mensaje: "Captura el descuento como un número entre 0 % y 100 %." };
  if (valor < 0) return { ok: false, mensaje: "El descuento no puede ser negativo: captura un valor entre 0 % y 100 %." };
  if (valor > 100) return { ok: false, mensaje: "El descuento no puede pasar de 100 %: captura un valor entre 0 % y 100 %." };
  return { ok: true, valor };
}

export type ValidacionPresupuesto =
  | { ok: true }
  | { ok: false; mensaje: string; renglonesSinPrecio: LineItem[] };

/** Misma regla para guardar, imprimir y preparar el envío. */
export function validarRenglonesPresupuesto(items: LineItem[]): ValidacionPresupuesto {
  if (items.length === 0) {
    return { ok: false, mensaje: "Agrega al menos un procedimiento.", renglonesSinPrecio: [] };
  }
  const sinPrecio = items.filter(renglonSinPrecio);
  if (sinPrecio.length > 0) {
    const nombres = sinPrecio.map((i) => i.procedure).join(", ");
    return {
      ok: false,
      mensaje:
        sinPrecio.length === 1
          ? `Falta el precio de «${nombres}». Captúralo o márcalo como cortesía autorizada.`
          : `Faltan los precios de ${sinPrecio.length} renglones: ${nombres}. Captúralos o márcalos como cortesía autorizada.`,
      renglonesSinPrecio: sinPrecio,
    };
  }
  return { ok: true };
}
