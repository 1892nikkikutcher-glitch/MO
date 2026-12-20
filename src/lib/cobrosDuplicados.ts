/**
 * Posibles cobros duplicados.
 *
 * Con la recepción en un celular y el consultorio en una computadora, los dos
 * pueden cobrar lo mismo a la vez: cada uno ve el saldo pendiente que tenía en
 * pantalla y no el cobro que el otro todavía no alcanzaba a sincronizar (o que
 * se hizo sin internet). Los dos cobros quedan guardados, cada uno con su
 * recibo, y el paciente termina con saldo a favor sin que nadie lo note.
 *
 * Esto no impide ni borra nada: solo señala, para que una persona decida, los
 * pares de cobros que se parecen demasiado — misma fecha, mismo monto, misma
 * forma de pago, los mismos conceptos — y se registraron con minutos de
 * diferencia. La hora sale del propio id del pago (los ids se crean con la hora
 * del dispositivo en milisegundos).
 *
 * Un cobro dividido en dos formas de pago NO se marca (son formas distintas), ni
 * dos conceptos distintos del mismo precio (llevan tratamientos distintos).
 */

import { montosIguales } from "./dinero";
import type { Pago } from "./patientData";

export type CobroDuplicado = {
  /** Los cobros que se parecen entre sí (dos o más), del más antiguo al más reciente. */
  pagos: Pago[];
  /** Minutos entre el primero y el último (redondeado hacia arriba, mínimo 1). */
  minutos: number;
};

/** Hora en la que se creó el pago, tomada de su id; `null` si el id no la trae. */
export function horaDeCreacionDePago(id: string): number | null {
  const m = /^(\d{12,14})(?:\D|$)/.exec(id);
  if (!m) return null;
  const ms = Number(m[1]);
  return ms > 946684800000 && ms < 4102444800000 ? ms : null; // entre 2000 y 2100
}

function firmaDeConceptos(p: Pago): string {
  return p.lineas
    .map((l) => l.tratamientoId ?? `texto:${l.label.trim().toLowerCase()}`)
    .sort()
    .join("|");
}

/** Agrupa los cobros que se parecen entre sí: tres cobros iguales son UN aviso con tres cobros, no tres avisos de dos. */
export function detectarCobrosDuplicados(pagos: Pago[], ventanaMinutos = 15): CobroDuplicado[] {
  const candidatos = pagos
    .filter((p) => p.total > 0 && p.lineas.length > 0)
    .map((p) => ({ pago: p, hora: horaDeCreacionDePago(p.id) }))
    .filter((c): c is { pago: Pago; hora: number } => c.hora !== null)
    .sort((x, y) => x.hora - y.hora);

  // Unión de pares parecidos en grupos (el cobro de en medio une a los de las puntas).
  const grupo = candidatos.map((_, i) => i);
  const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  for (let i = 0; i < candidatos.length; i++) {
    for (let j = i + 1; j < candidatos.length; j++) {
      if (candidatos[j].hora - candidatos[i].hora > ventanaMinutos * 60_000) break;
      const a = candidatos[i].pago;
      const b = candidatos[j].pago;
      if (a.fecha !== b.fecha || a.formaPago !== b.formaPago) continue;
      if (!montosIguales(a.total, b.total)) continue;
      if (firmaDeConceptos(a) !== firmaDeConceptos(b)) continue;
      grupo[raiz(j)] = raiz(i);
    }
  }

  const porRaiz = new Map<number, typeof candidatos>();
  candidatos.forEach((c, i) => porRaiz.set(raiz(i), [...(porRaiz.get(raiz(i)) ?? []), c]));
  return [...porRaiz.values()]
    .filter((g) => g.length >= 2)
    .map((g) => ({
      pagos: g.map((c) => c.pago),
      minutos: Math.max(1, Math.ceil((g[g.length - 1].hora - g[0].hora) / 60_000)),
    }));
}
