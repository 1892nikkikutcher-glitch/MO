/** Acciones que reescriben o borran mucho a la vez (reparar saldos, restaurar, importar, ajustar precios, equipo,
 * eliminar un expediente) no se hacen sin conexión: partirían de una copia incompleta o vieja del aparato y, al volver
 * la red, pisarían lo que hicieron los demás. Los cambios pequeños sí pueden esperar en cola (escrituraSinEsperar.ts). */
export class SinConexionError extends Error {
  constructor(accion: string) {
    super(mensajeSinConexion(accion));
    this.name = "SinConexionError";
  }
}

export const mensajeSinConexion = (accion: string) => `Necesitas internet para ${accion}.`;

export function exigirConexion(accion: string, enLinea: boolean): void {
  if (!enLinea) throw new SinConexionError(accion);
}

/** El mensaje para la pantalla: el de falta de conexión tal cual; cualquier otro error, el texto de siempre. */
export function textoDeError(err: unknown, porDefecto: string): string {
  return err instanceof SinConexionError ? err.message : porDefecto;
}
