/** La forma de pago «Recompensas» (el saldo a favor del paciente). Vive aparte, sin dependencias, para que cualquier
 * pantalla, recibo o PDF pueda usarla sin arrastrar el resto de la lógica del programa. */

/** Cómo se guarda y se muestra hoy. */
export const FORMA_PAGO_CASHBACK = "Recompensas";

/** Nombres con los que esta forma de pago se guardó antes: los pagos ya hechos con ellos siguen siendo recompensas. */
export const NOMBRES_ANTERIORES_FORMA_CASHBACK = ["Saldo Sonríe", "Cashback"];

export const esFormaPagoCashback = (forma: string) =>
  forma === FORMA_PAGO_CASHBACK || NOMBRES_ANTERIORES_FORMA_CASHBACK.includes(forma);

/** Cómo mostrar la forma de un pago: los guardados con un nombre anterior se ven con el nombre de hoy. */
export const etiquetaFormaPago = (forma: string) => (esFormaPagoCashback(forma) ? FORMA_PAGO_CASHBACK : forma);
