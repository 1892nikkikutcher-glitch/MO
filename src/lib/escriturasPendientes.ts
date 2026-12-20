import { waitForPendingWrites } from "firebase/firestore";
import { db } from "@/lib/firebase";

/** ¿Quedan escrituras que Firestore todavía no confirma con el servidor? El SDK no da un conteo; `waitForPendingWrites`
 * resuelve al instante si no hay nada pendiente y se queda esperando si sí. Se compara contra un plazo corto: si no
 * resolvió en `esperaMs`, hay pendientes.
 *
 * Solo hay UN sondeo abierto a la vez: cada llamada a `waitForPendingWrites` deja un callback registrado en el SDK
 * hasta que llegan sus escrituras, y sin conexión durante horas se acumularían miles. Mientras el sondeo anterior sigue
 * sin resolverse, las escrituras que esperaba siguen pendientes — se responde `true` sin abrir otro. */
let sondeoAbierto = false;

export function probarEscriturasPendientes(esperaMs = 1200): Promise<boolean> {
  if (sondeoAbierto) return Promise.resolve(true);
  sondeoAbierto = true;
  return new Promise((resolver) => {
    let respondido = false;
    const responder = (valor: boolean) => {
      if (respondido) return;
      respondido = true;
      resolver(valor);
    };
    waitForPendingWrites(db)
      .catch(() => undefined) // sesión cerrada o cliente terminado: no hay nada que esperar
      .then(() => {
        sondeoAbierto = false;
        responder(false);
      });
    setTimeout(() => responder(true), esperaMs);
  });
}
