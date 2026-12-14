/** Qué pasa cuando se captura más dinero del que le falta a un cargo: nunca se recorta en silencio.
 * Se aplica lo que el cargo admite y lo que sobra se muestra aparte, para decidir de forma explícita si se ajusta
 * el monto o el excedente queda como saldo a favor del paciente (un anticipo sin asignar). */

import { montoMayorQue, redondearDinero } from "./dinero";

export type ReparticionAbono = {
  /** Lo que se captura (nunca negativo). */
  capturado: number;
  /** Lo que se aplica al cargo: nunca más que su saldo pendiente. */
  aplicado: number;
  /** Lo que excede el saldo del cargo (0 si no excede). */
  exceso: number;
};

export function repartirAbono(capturado: number, pendiente: number): ReparticionAbono {
  const monto = redondearDinero(Math.max(0, Number.isFinite(capturado) ? capturado : 0));
  const saldo = redondearDinero(Math.max(0, pendiente));
  const aplicado = montoMayorQue(monto, saldo) ? saldo : monto;
  return { capturado: monto, aplicado, exceso: redondearDinero(monto - aplicado) };
}
