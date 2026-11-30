/** Cobrar desde una cita: ¿lo que dice la cita ya está en el presupuesto del paciente?
 *
 * Al abrir "Agregar pago" desde una cita, el cobro ofrece el tratamiento y el costo de la cita como un servicio nuevo. Si el
 * paciente ya tenía ese mismo tratamiento presupuestado, ese servicio nuevo lo duplicaba: el presupuesto original seguía
 * ahí (contando como presupuestado y como pendiente) y, aparte, nacía otro registro por lo mismo, ya pagado.
 *
 * Aquí se busca cada tratamiento de la cita entre lo que se puede cobrar del paciente. Solo si TODOS están ya presupuestados
 * se cobran esos renglones; si alguno no está, se deja el comportamiento de siempre (un servicio nuevo), para no adivinar.
 *
 * Lógica pura, sin React ni Firestore. */

import type { RenglonCobrable } from "./cuentaPaciente";

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Los renglones ya presupuestados que corresponden a los tratamientos de la cita, o null si alguno no está presupuestado.
 * El concepto de la cita llega como los tratamientos unidos por coma. Un renglón no se usa dos veces. */
export function renglonesPresupuestadosDeLaCita(pendientes: RenglonCobrable[], concepto: string): RenglonCobrable[] | null {
  const nombres = concepto
    .split(",")
    .map(normalizar)
    .filter(Boolean);
  if (nombres.length === 0) return null;
  const usados = new Set<string>();
  const encontrados: RenglonCobrable[] = [];
  for (const nombre of nombres) {
    const renglon = pendientes.find((r) => !usados.has(r.id) && normalizar(r.label) === nombre);
    if (!renglon) return null;
    usados.add(renglon.id);
    encontrados.push(renglon);
  }
  return encontrados;
}
