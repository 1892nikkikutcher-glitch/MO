/** Textos del programa de cashback para el paciente: los términos y condiciones (siempre iguales a lo configurado)
 * y el mensaje de saldo por WhatsApp. Lógica pura. */

import { montoMaximoCanje, type CashbackConfig, type SaldoCashback } from "./cashback";

const pesos = (n: number) => `$${n.toLocaleString("es-MX", { maximumFractionDigits: 2 })}`;
const num = (n: number) => (Number.isInteger(n) ? String(n) : String(n));

function fechaLarga(iso: string): string {
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/** Los términos principales del programa, armados con lo que está configurado, para anunciarlos al paciente tal cual. */
export function terminosCashback(config: CashbackConfig): string[] {
  const t: string[] = [];
  t.push(`El paciente acumula ${num(config.porcentaje)}% del importe efectivamente pagado en servicios participantes a precio regular.`);
  t.push(config.liberarSiguienteDia ? "El saldo estará disponible a partir de la siguiente visita." : "El saldo está disponible desde que se aprueba.");
  const usa: string[] = [];
  if (config.porcentajeMaxCanje > 0) usa.push(`hasta ${num(config.porcentajeMaxCanje)}% del valor de una atención elegible`);
  if (config.topeCanjePorVisita > 0) usa.push(`con un máximo de ${pesos(config.topeCanjePorVisita)} por visita`);
  t.push(usa.length > 0 ? `Puede utilizarse ${usa.join(", ")}.` : "Puede utilizarse en atenciones elegibles.");
  if (config.saldoMaximo > 0) t.push(`El saldo máximo acumulable es de ${pesos(config.saldoMaximo)}.`);
  t.push(config.vigenciaMeses > 0 ? `El saldo tiene vigencia de ${config.vigenciaMeses} ${config.vigenciaMeses === 1 ? "mes" : "meses"} desde su generación.` : "El saldo no vence.");
  t.push(
    config.transferible
      ? "No puede cambiarse por efectivo ni utilizarse para pagar adeudos anteriores. Puede transferirse a otro paciente con autorización de la clínica."
      : "No puede cambiarse por efectivo, transferirse ni utilizarse para pagar adeudos anteriores."
  );
  t.push("No aplica conjuntamente con promociones, paquetes, membresías, cortesías o tarifas especiales.");
  t.push("Las recompensas nuevas se calculan después de descontar el saldo utilizado.");
  t.push("En cancelaciones o devoluciones se reversará el saldo generado.");
  t.push("La clínica mostrará al paciente su saldo, movimientos y vencimientos.");
  return t;
}

/** Mensaje de WhatsApp con el saldo del paciente y lo que puede cubrir. Sin presión: el saldo mejora la experiencia, la cita la define lo clínico. */
export function mensajeSaldoWhatsApp(args: {
  paciente: string;
  clinica: string;
  saldo: Pick<SaldoCashback, "disponible" | "porLiberar" | "proximoAVencer">;
  config: CashbackConfig;
}): string {
  const { saldo, config } = args;
  const primerNombre = args.paciente.trim().split(/\s+/)[0] || "";
  const L: string[] = [`Hola, ${primerNombre}.`];
  const total = saldo.disponible + saldo.porLiberar;
  if (total <= 0) {
    L.push(`Por el momento no tienes recompensas en ${args.clinica || "tu clínica"}. Con ${num(config.porcentaje)}% de tus pagos elegibles puedes acumular saldo para tus próximas atenciones.`);
    return L.join(" ");
  }
  L.push(`Tienes ${pesos(total)} disponibles en tus Recompensas de ${args.clinica || "tu clínica"}${saldo.porLiberar > 0 && saldo.disponible > 0 ? ` (${pesos(saldo.porLiberar)} se liberan mañana)` : saldo.porLiberar > 0 ? " (se libera a partir de mañana)" : ""}.`);
  const cubre: string[] = [];
  if (config.porcentajeMaxCanje > 0) cubre.push(`hasta ${num(config.porcentajeMaxCanje)}% de una atención elegible`);
  if (config.topeCanjePorVisita > 0) cubre.push(`con un máximo de ${pesos(config.topeCanjePorVisita)} por visita`);
  if (cubre.length > 0) L.push(`Tu saldo puede cubrir ${cubre.join(", ")}.`);
  if (saldo.proximoAVencer) L.push(`Vence el ${fechaLarga(saldo.proximoAVencer.fecha)}.`);
  L.push("Tu atención se programa según tu seguimiento clínico; el saldo solo te ayuda a aprovecharla mejor.");
  return L.join(" ");
}

/** La línea con el saldo de cashback del paciente para el recibo de pago por WhatsApp (nada si no tiene). Cuenta lo ganado
 * con este pago (que se libera para la siguiente visita) y lo dice aparte, para que el total no confunda. */
export function lineaCashbackRecibo(saldo: Pick<SaldoCashback, "disponible" | "porLiberar" | "proximoAVencer">): string {
  const total = saldo.disponible + saldo.porLiberar;
  if (total <= 0) return "";
  const ganado = saldo.porLiberar > 0 ? ` (incluye ${pesos(saldo.porLiberar)} ganados hoy, disponibles desde tu siguiente visita)` : "";
  const vence = saldo.proximoAVencer ? ` Vence el ${fechaLarga(saldo.proximoAVencer.fecha)}.` : "";
  return `\n\n💰 Tu saldo de recompensas: *${pesos(total)}*${ganado}.${vence}`;
}

/** La línea que se agrega al recordatorio de una cita: cuánto cashback tiene el paciente para esa atención (nada si no tiene).
 * Cuenta lo que se libera mañana, porque para la próxima visita ya estará disponible. */
export function lineaCashbackRecordatorio(saldo: Pick<SaldoCashback, "disponible" | "porLiberar" | "proximoAVencer">, config: CashbackConfig): string {
  const total = saldo.disponible + saldo.porLiberar;
  if (total <= 0) return "";
  const limite: string[] = [];
  if (config.porcentajeMaxCanje > 0) limite.push(`hasta ${num(config.porcentajeMaxCanje)}% de tu atención`);
  if (config.topeCanjePorVisita > 0) limite.push(`máximo ${pesos(config.topeCanjePorVisita)} por visita`);
  const cubre = limite.length > 0 ? ` Puedes usarlas en tu cita: ${limite.join(", ")}.` : " Puedes usarlas en tu cita.";
  const vence = saldo.proximoAVencer ? ` Vence el ${fechaLarga(saldo.proximoAVencer.fecha)}.` : "";
  return `\n\n💰 Tienes *${pesos(total)}* de recompensas disponibles.${cubre}${vence}`;
}

/** El aviso que se muestra al cobrar: cuánto Cashback tiene el paciente y si ya lo puede usar hoy (null si no tiene nada
 * que decir). Lo ganado hoy se libera mañana y lo que espera aprobación todavía no cuenta, y se dice así. */
export function avisoCashbackEnPago(
  saldo: Pick<SaldoCashback, "disponible" | "porLiberar" | "porAprobar" | "proximoAVencer">,
  config: CashbackConfig
): { titulo: string; detalle: string[]; puedeUsar: boolean } | null {
  if (saldo.disponible > 0) {
    const detalle: string[] = [];
    const limite: string[] = [];
    if (config.porcentajeMaxCanje > 0) limite.push(`hasta ${num(config.porcentajeMaxCanje)}% del valor de la atención`);
    if (config.topeCanjePorVisita > 0) limite.push(`máximo ${pesos(config.topeCanjePorVisita)} por visita`);
    if (limite.length > 0) detalle.push(`Puede cubrir ${limite.join(", ")}.`);
    if (saldo.proximoAVencer) detalle.push(`Vence el ${fechaLarga(saldo.proximoAVencer.fecha)}.`);
    if (saldo.porLiberar > 0) detalle.push(`Además tiene ${pesos(saldo.porLiberar)} que podrá usar desde mañana.`);
    return { titulo: `Este paciente tiene ${pesos(saldo.disponible)} de recompensas disponibles.`, detalle, puedeUsar: true };
  }
  if (!config.activo) return null;
  if (saldo.porLiberar > 0) {
    return { titulo: `Este paciente tiene ${pesos(saldo.porLiberar)} de recompensas que podrá usar desde mañana.`, detalle: [], puedeUsar: false };
  }
  if (saldo.porAprobar > 0) {
    return { titulo: `Este paciente tiene ${pesos(saldo.porAprobar)} de recompensas esperando aprobación.`, detalle: [], puedeUsar: false };
  }
  return null;
}

/** El "Monedero electrónico" del paciente dentro de su cita: cuánto tiene y cuánto podría usar con el costo estimado de
 * esta cita (null si no hay nada que mostrar, por ejemplo con el programa apagado y sin saldo). */
export function monederoEnCita(
  saldo: Pick<SaldoCashback, "disponible" | "porLiberar" | "porAprobar" | "proximoAVencer">,
  config: CashbackConfig,
  costoTexto: string
): { titulo: string; lineas: string[] } | null {
  const lineas: string[] = [];
  const costo = Number(costoTexto.replace(/[^0-9.]/g, ""));

  if (saldo.disponible > 0) {
    if (costo > 0) {
      lineas.push(`Con el costo estimado de ${pesos(costo)} puede usar hasta ${pesos(montoMaximoCanje(saldo.disponible, costo, config))} en esta cita.`);
    } else {
      const limite: string[] = [];
      if (config.porcentajeMaxCanje > 0) limite.push(`hasta ${num(config.porcentajeMaxCanje)}% del valor de la atención`);
      if (config.topeCanjePorVisita > 0) limite.push(`máximo ${pesos(config.topeCanjePorVisita)} por visita`);
      if (limite.length > 0) lineas.push(`Puede usar ${limite.join(", ")}. Escribe el costo estimado para ver cuánto sería.`);
    }
    if (saldo.proximoAVencer) lineas.push(`Vence el ${fechaLarga(saldo.proximoAVencer.fecha)}.`);
    if (saldo.porLiberar > 0) lineas.push(`Además tiene ${pesos(saldo.porLiberar)} que podrá usar desde mañana.`);
    lineas.push("El recordatorio de WhatsApp le avisa su saldo.");
    return { titulo: `${pesos(saldo.disponible)} disponibles`, lineas };
  }
  if (saldo.porLiberar > 0) {
    return { titulo: `${pesos(saldo.porLiberar)} que podrá usar desde mañana`, lineas: ["El recordatorio de WhatsApp le avisa su saldo."] };
  }
  if (!config.activo) return null;
  if (saldo.porAprobar > 0) return { titulo: `${pesos(saldo.porAprobar)} esperando aprobación`, lineas: [] };
  return { titulo: "Sin saldo por ahora", lineas: [`Gana ${num(config.porcentaje)}% de lo que pague en tratamientos.`] };
}
