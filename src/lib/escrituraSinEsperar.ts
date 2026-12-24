/** Escrituras de Firestore que no dejan la pantalla colgada sin internet.
 *
 * `setDoc`/`updateDoc` guardan al instante en el dispositivo, pero su promesa NO termina hasta que responde el
 * servidor: sin conexión, un botón que la espera se queda en «Guardando…» para siempre (pasaba con las notas de
 * evolución). Aquí se espera la respuesta solo si hay conexión y por un plazo; si no llega, se sigue adelante con la
 * escritura en la cola de Firestore, que se envía sola. */

export type Escritura = {
  /** true: guardada en el dispositivo, el servidor todavía no la confirma. */
  enCola: boolean;
  /** Termina cuando el servidor la confirma (o falla si la rechaza). Puede no terminar nunca si no vuelve la red. */
  confirmacion: Promise<void>;
};

export const PLAZO_CONFIRMACION_MS = 8000;

export const escrituraYaConfirmada = (): Escritura => ({ enCola: false, confirmacion: Promise.resolve() });

export async function escribirSinColgarse(
  escritura: Promise<unknown>,
  enLinea: boolean,
  plazoMs = PLAZO_CONFIRMACION_MS
): Promise<Escritura> {
  const confirmacion = escritura.then(() => undefined);
  const enCola = (): Escritura => {
    // Si el servidor la rechaza después, ya no hay quien lo espere: queda en la consola.
    confirmacion.catch((err) => console.error("[MO] El servidor rechazó un cambio que esperaba conexión:", err));
    return { enCola: true, confirmacion };
  };
  if (!enLinea) return enCola();

  let reloj: ReturnType<typeof setTimeout> | undefined;
  const plazo = new Promise<"plazo">((resolver) => {
    reloj = setTimeout(() => resolver("plazo"), plazoMs);
  });
  try {
    // Un rechazo dentro del plazo (p. ej. sin permiso) sale como error para quien guardó.
    const resultado = await Promise.race([confirmacion.then(() => "confirmada" as const), plazo]);
    return resultado === "plazo" ? enCola() : { enCola: false, confirmacion };
  } finally {
    clearTimeout(reloj);
  }
}
