/** Pagar un mismo cobro con dos formas de pago (por ejemplo $2,000 con tarjeta y $500 en efectivo).
 *
 * Cada forma queda como su propio pago, con su monto y su forma: así el corte de caja, Fondos y Reportes separan el
 * efectivo de lo electrónico sin ningún cambio. Lo único que se comparte es el recibo, que sale uno solo con el desglose.
 *
 * Lógica pura, sin React ni Firestore. */

import { redondearDinero } from "./dinero";
import { etiquetaFormaPago } from "./formaPagoRecompensas";
import { formatCurrency, type LineaPago, type Pago } from "./patientData";

/** Reparte las líneas de dinero de un cobro entre dos pagos: la segunda forma se lleva `montoSegunda` (tomado desde la
 * última línea hacia atrás, partiendo una línea si hace falta) y la primera conserva el resto. Los totales siempre suman
 * lo mismo que las líneas de entrada. */
export function dividirLineasEnDos(lineas: LineaPago[], montoSegunda: number): { primera: LineaPago[]; segunda: LineaPago[] } {
  let falta = redondearDinero(Math.max(0, montoSegunda));
  const primera: LineaPago[] = [];
  const segunda: LineaPago[] = [];
  for (let i = lineas.length - 1; i >= 0; i--) {
    const l = lineas[i];
    if (falta <= 0 || l.monto <= 0) {
      primera.unshift(l);
      continue;
    }
    if (l.monto <= falta) {
      segunda.unshift(l);
      falta = redondearDinero(falta - l.monto);
      continue;
    }
    const resto = redondearDinero(l.monto - falta);
    primera.unshift({ ...l, monto: resto });
    segunda.unshift({ ...l, id: `${l.id}-b`, monto: falta });
    falta = 0;
  }
  return { primera, segunda };
}

const total = (lineas: LineaPago[]) => redondearDinero(lineas.reduce((s, l) => s + l.monto, 0));
export { total as totalDeLineas };

/** El recibo de un cobro pagado con varias formas: un solo pago "de papel" con todas las líneas juntas, el total y el
 * desglose de cómo se pagó. No se guarda: los pagos de verdad siguen siendo uno por forma. Con un solo pago lo devuelve igual. */
export function combinarPagosParaRecibo(pagos: Pago[]): Pago {
  if (pagos.length === 1) return pagos[0];
  const [base] = pagos;
  const juntas = new Map<string, LineaPago>();
  for (const l of pagos.flatMap((p) => p.lineas)) {
    const clave = [l.tratamientoId ?? "", l.label, l.folio ?? "", l.sinAsignar ? "1" : "0"].join("|");
    const previa = juntas.get(clave);
    juntas.set(clave, previa ? { ...previa, monto: redondearDinero(previa.monto + l.monto) } : l);
  }
  const claves = [...new Set(pagos.map((p) => p.clavePago).filter((c): c is string => Boolean(c)))];
  const favor = redondearDinero(pagos.reduce((s, p) => s + (p.saldoAFavorAplicado ?? 0), 0));
  const { clavePago: _clave, saldoAFavorAplicado: _favor, ...sinOpcionales } = base;
  return {
    ...sinOpcionales,
    formaPago: pagos.map((p) => `${etiquetaFormaPago(p.formaPago)} ${formatCurrency(p.total)}`).join(" + "),
    lineas: [...juntas.values()],
    total: redondearDinero(pagos.reduce((s, p) => s + p.total, 0)),
    facturar: pagos.some((p) => p.facturar),
    ...(claves.length > 0 ? { clavePago: claves.join(" / ") } : {}),
    ...(favor > 0 ? { saldoAFavorAplicado: favor } : {}),
  };
}
