/** Procesa la cola de pendientes de este dispositivo cuando hay conexión. Sin React ni Firebase: todo lo que toca el
 * mundo entra por `DependenciasProcesador`, para probarlo con errores y relojes falsos. El cableado real (Firestore,
 * Storage, cashback, saldos) está en `PatientDataContext.tsx`.
 *
 * Reglas:
 *  - Primero las devoluciones, luego las fotos; cada grupo en el orden en que se crearon.
 *  - Un error de red reprograma esa tarea (con espera creciente) y detiene la ronda: si no hay red, intentar las
 *    demás solo gasta batería. Un error de fondo la marca "rechazada" y la ronda sigue.
 *  - La devolución se confirma UNA vez (idempotente por su id) y eso queda anotado ANTES de los efectos de después,
 *    para que un reintento no vuelva a confirmar ni se salte los efectos. */

import {
  clasificarErrorDeCola,
  esDeEstaCuenta,
  esRechazoDePermiso,
  INTENTOS_ANTES_DE_RECHAZAR_PERMISO,
  lista,
  retrasoDeReintentoMs,
  type TareaCola,
  type TareaDevolucion,
  type TareaFoto,
} from "./colaSinConexionPuro";

export interface DependenciasProcesador {
  ahora: () => number;
  /** Confirma la devolución en el servidor (transacción idempotente). Lanza si la rechaza. */
  confirmarDevolucion: (t: TareaDevolucion) => Promise<{ idempotente: boolean }>;
  /** Lo de después de confirmar: devolver el cashback del pago y poner al día el saldo del paciente. */
  aplicarEfectosDevolucion: (t: TareaDevolucion) => Promise<void>;
  /** Sube el archivo y crea su registro en el expediente. Lanza si no pudo. */
  subirFoto: (t: TareaFoto) => Promise<void>;
  guardar: (id: string, cambios: Partial<TareaCola>) => Promise<TareaCola | null>;
  /** La tarea tal como está guardada ahora (puede haber avanzado durante esta ronda). */
  obtener: (id: string) => Promise<TareaCola | undefined>;
  quitar: (id: string) => Promise<void>;
}

export type ResultadoRonda = {
  confirmadas: number;
  fotosSubidas: number;
  rechazadas: number;
  reprogramadas: number;
  /** La ronda se detuvo por falta de red. */
  sinRed: boolean;
};

/** Texto que ve una persona cuando el servidor rechaza algo. */
export function mensajeDeRechazo(err: unknown, tipo: TareaCola["tipo"]): string {
  const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : "";
  if (esRechazoDePermiso(err)) {
    return tipo === "devolucion"
      ? "Tu cuenta no tiene permiso para registrar esta devolución."
      : "Tu cuenta no tiene permiso para subir esta foto.";
  }
  if (code === "storage/object-not-found" || code === "not-found") return "Ya no existe el registro al que pertenecía.";
  if (code === "storage/quota-exceeded") return "El almacenamiento de la clínica está lleno.";
  const mensaje = err instanceof Error ? err.message : "";
  return mensaje || (tipo === "devolucion" ? "El servidor no aceptó la devolución." : "No se pudo subir la foto.");
}

export async function procesarCola(
  tareas: readonly TareaCola[],
  clinicUid: string,
  uid: string,
  deps: DependenciasProcesador
): Promise<ResultadoRonda> {
  const r: ResultadoRonda = { confirmadas: 0, fotosSubidas: 0, rechazadas: 0, reprogramadas: 0, sinRed: false };
  const propias = tareas.filter((t) => esDeEstaCuenta(t, clinicUid, uid) && lista(t, deps.ahora()));
  const orden = [...propias.filter((t) => t.tipo === "devolucion"), ...propias.filter((t) => t.tipo === "foto")];

  for (const original of orden) {
    const t: TareaCola = original;
    try {
      if (t.tipo === "devolucion") {
        await procesarDevolucion(t, deps, () => r.confirmadas++);
      } else {
        await deps.subirFoto(t);
        await deps.quitar(t.id);
        r.fotosSubidas++;
      }
    } catch (err) {
      const clase = clasificarErrorDeCola(err);
      const intentos = t.intentos + 1;
      const pasajero = clase === "red" || (esRechazoDePermiso(err) && intentos < INTENTOS_ANTES_DE_RECHAZAR_PERMISO);
      if (pasajero) {
        await deps.guardar(t.id, {
          intentos,
          proximoIntento: deps.ahora() + retrasoDeReintentoMs(intentos),
          ultimoError: err instanceof Error ? err.message : String(err),
        });
        r.reprogramadas++;
        if (clase === "red") {
          r.sinRed = true;
          break;
        }
      } else {
        // Una devolución que ya se confirmó (aunque sea en esta misma ronda) no puede quedar "rechazada" por un fallo
        // de lo de después: el dinero ya está registrado.
        const ahoraGuardada = t.tipo === "devolucion" ? await deps.obtener(t.id) : undefined;
        const yaConfirmada = !!ahoraGuardada && ahoraGuardada.tipo === "devolucion" && !!ahoraGuardada.confirmadaEn;
        await deps.guardar(t.id, {
          estado: yaConfirmada ? "confirmada" : "rechazada",
          intentos,
          ultimoError: mensajeDeRechazo(err, t.tipo),
        });
        if (!yaConfirmada) r.rechazadas++;
      }
    }
  }
  return r;
}

async function procesarDevolucion(inicial: TareaDevolucion, deps: DependenciasProcesador, alConfirmar: () => void) {
  let t = inicial;
  if (!t.confirmadaEn) {
    await deps.confirmarDevolucion(t);
    const guardada = await deps.guardar(t.id, { confirmadaEn: new Date(deps.ahora()).toISOString() });
    // Si otra pestaña la quitó mientras tanto, no hay nada más que hacer aquí.
    if (!guardada) return;
    t = guardada as TareaDevolucion;
  }
  if (!t.efectosAplicados) {
    await deps.aplicarEfectosDevolucion(t);
    const guardada = await deps.guardar(t.id, { efectosAplicados: true });
    if (!guardada) return;
  }
  await deps.guardar(t.id, { estado: "confirmada", ultimoError: undefined });
  alConfirmar();
}
