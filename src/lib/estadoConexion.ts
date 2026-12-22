/** Estado de conexión y de sincronización de este dispositivo (Fase 2 del modo sin conexión). Sin React ni `window`
 * en la fábrica, para probarla con relojes falsos; el singleton del navegador está en `useEstadoConexion.ts`.
 *
 * Dos preguntas distintas:
 *  - ¿Llego a internet? Un latido (`/api/ping`) cada 25 s con conexión y cada 5 s sin ella; `navigator.onLine === false`
 *    se cree de inmediato (el dispositivo ya sabe que no tiene red), pero un fallo del latido necesita DOS seguidos
 *    para declarar "sin conexión" — una señal débil que tarda una vez no debe asustar a recepción.
 *  - ¿Hay cambios guardados solo en este dispositivo? Se sondea cada 2 s con `waitForPendingWrites` de Firestore (ver
 *    `escriturasPendientes.ts`); el SDK no da un conteo, solo "ya todo llegó al servidor" o "todavía no". */

export interface EstadoConexion {
  /** El latido llega al servidor (o el dispositivo aún no ha tenido motivo para dudarlo). */
  enLinea: boolean;
  /** Cuándo (ms) se perdió la conexión en esta sesión; null si no se ha perdido. */
  desde: number | null;
  /** Último latido exitoso conocido (ms), también de sesiones anteriores en este dispositivo (localStorage). */
  ultimaConexion: number | null;
  /** Hay escrituras que Firestore todavía no confirma con el servidor. */
  hayPendientes: boolean;
  /** Cuándo (ms) volvió la conexión tras una caída, para el aviso verde; null si no ha vuelto. */
  reconectadoEn: number | null;
}

/** Valor para el servidor y el primer render del cliente (iguales, para no romper la hidratación). */
export const ESTADO_INICIAL: EstadoConexion = {
  enLinea: true,
  desde: null,
  ultimaConexion: null,
  hayPendientes: false,
  reconectadoEn: null,
};

export const INTERVALO_LATIDO_EN_LINEA_MS = 25_000;
export const INTERVALO_LATIDO_SIN_CONEXION_MS = 5_000;
export const REINTENTO_TRAS_FALLO_MS = 3_000;
export const INTERVALO_PENDIENTES_MS = 2_000;
/** Fallos seguidos del latido antes de declarar "sin conexión". */
export const FALLOS_PARA_DESCONECTAR = 2;

export interface DependenciasConexion {
  /** true si el servidor respondió. Nunca debe lanzar. */
  ping: () => Promise<boolean>;
  /** true si hay escrituras sin confirmar. Nunca debe lanzar. */
  probarPendientes: () => Promise<boolean>;
  ahora: () => number;
  /** `navigator.onLine` al arrancar. */
  navegadorEnLinea: boolean;
  leerUltimaConexion: () => number | null;
  guardarUltimaConexion: (ms: number) => void;
}

export interface FabricaEstadoConexion {
  getSnapshot: () => EstadoConexion;
  subscribe: (escuchar: () => void) => () => void;
  /** El navegador avisó `offline`: se cree de inmediato. */
  alDesconectarseElNavegador: () => void;
  /** El navegador avisó `online` o la pestaña volvió a verse: se revisa ya, sin esperar al siguiente latido. */
  revisarAhora: () => void;
}

export function crearEstadoConexion(deps: DependenciasConexion): FabricaEstadoConexion {
  const ultimaGuardada = deps.leerUltimaConexion();
  let estado: EstadoConexion = {
    ...ESTADO_INICIAL,
    enLinea: deps.navegadorEnLinea,
    desde: deps.navegadorEnLinea ? null : deps.ahora(),
    ultimaConexion: ultimaGuardada,
  };
  let ultimoOk: number | null = ultimaGuardada;
  let fallosSeguidos = 0;
  const oyentes = new Set<() => void>();
  let temporizadorLatido: ReturnType<typeof setTimeout> | null = null;
  let temporizadorPendientes: ReturnType<typeof setTimeout> | null = null;
  let activo = false;
  /** Para descartar respuestas de un latido que ya no es el vigente (p. ej. llegó `offline` mientras volaba). */
  let generacion = 0;

  function cambiar(parcial: Partial<EstadoConexion>) {
    const siguiente = { ...estado, ...parcial };
    const igual = (Object.keys(siguiente) as (keyof EstadoConexion)[]).every((k) => siguiente[k] === estado[k]);
    if (igual) return;
    estado = siguiente;
    oyentes.forEach((o) => o());
  }

  function programarLatido(ms: number) {
    if (!activo) return;
    if (temporizadorLatido) clearTimeout(temporizadorLatido);
    temporizadorLatido = setTimeout(() => void latir(), ms);
  }

  async function latir() {
    if (!activo) return;
    const miGeneracion = ++generacion;
    const ok = await deps.ping();
    if (!activo || miGeneracion !== generacion) return;
    if (ok) {
      fallosSeguidos = 0;
      const ahora = deps.ahora();
      ultimoOk = ahora;
      deps.guardarUltimaConexion(ahora);
      if (!estado.enLinea) {
        cambiar({ enLinea: true, desde: null, ultimaConexion: ahora, reconectadoEn: ahora });
      }
      programarLatido(INTERVALO_LATIDO_EN_LINEA_MS);
      return;
    }
    fallosSeguidos += 1;
    if (estado.enLinea && fallosSeguidos >= FALLOS_PARA_DESCONECTAR) {
      cambiar({ enLinea: false, desde: deps.ahora(), ultimaConexion: ultimoOk, reconectadoEn: null });
    }
    programarLatido(estado.enLinea ? REINTENTO_TRAS_FALLO_MS : INTERVALO_LATIDO_SIN_CONEXION_MS);
  }

  async function sondearPendientes() {
    if (!activo) return;
    const hay = await deps.probarPendientes();
    if (!activo) return;
    cambiar({ hayPendientes: hay });
    if (temporizadorPendientes) clearTimeout(temporizadorPendientes);
    temporizadorPendientes = setTimeout(() => void sondearPendientes(), INTERVALO_PENDIENTES_MS);
  }

  function arrancar() {
    activo = true;
    // Si el dispositivo ya dice que no hay red, no hace falta esperar a que fallen dos latidos.
    void latir();
    void sondearPendientes();
  }

  function detener() {
    activo = false;
    generacion += 1;
    if (temporizadorLatido) clearTimeout(temporizadorLatido);
    if (temporizadorPendientes) clearTimeout(temporizadorPendientes);
    temporizadorLatido = null;
    temporizadorPendientes = null;
  }

  return {
    getSnapshot: () => estado,
    subscribe(escuchar) {
      oyentes.add(escuchar);
      if (oyentes.size === 1) arrancar();
      return () => {
        oyentes.delete(escuchar);
        if (oyentes.size === 0) detener();
      };
    },
    alDesconectarseElNavegador() {
      fallosSeguidos = FALLOS_PARA_DESCONECTAR;
      generacion += 1; // lo que esté volando ya no vale
      if (estado.enLinea) cambiar({ enLinea: false, desde: deps.ahora(), ultimaConexion: ultimoOk, reconectadoEn: null });
      programarLatido(INTERVALO_LATIDO_SIN_CONEXION_MS);
    },
    revisarAhora() {
      if (!activo) return;
      void latir();
      void sondearPendientes();
    },
  };
}

/** "hace unos segundos", "hace 12 min", "hace 3 h", "hace 2 días". */
export function textoHace(desdeMs: number, ahoraMs: number): string {
  const seg = Math.max(0, Math.floor((ahoraMs - desdeMs) / 1000));
  if (seg < 60) return "hace unos segundos";
  const min = Math.floor(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `hace ${dias} ${dias === 1 ? "día" : "días"}`;
}

/** "10:42" en la hora local del dispositivo. */
export function horaLocal(ms: number): string {
  const f = new Date(ms);
  return `${String(f.getHours()).padStart(2, "0")}:${String(f.getMinutes()).padStart(2, "0")}`;
}

export type FaseAviso = "sin-conexion" | "sincronizando" | null;

/** Qué aviso fijo mostrar arriba: sin conexión, sincronizando (con conexión pero con cambios sin confirmar), o nada. */
export function faseDelAviso(e: Pick<EstadoConexion, "enLinea" | "hayPendientes">): FaseAviso {
  if (!e.enLinea) return "sin-conexion";
  if (e.hayPendientes) return "sincronizando";
  return null;
}

/** Texto del aviso "sin conexión" según lo que el dispositivo sabe. */
export function textoSinConexion(e: EstadoConexion, ahoraMs: number): { titulo: string; detalle: string } {
  const referencia = e.desde ?? e.ultimaConexion;
  const titulo =
    e.ultimaConexion != null
      ? `Sin conexión — última conexión a las ${horaLocal(e.ultimaConexion)} (${textoHace(e.ultimaConexion, ahoraMs)}).`
      : referencia != null
        ? `Sin conexión desde las ${horaLocal(referencia)}.`
        : "Sin conexión.";
  const detalle = e.hayPendientes
    ? "Hay cambios guardados solo en este dispositivo: se enviarán solos al volver la señal. No cierres sesión todavía."
    : "Lo que ves es lo último que se cargó; puedes registrar pagos, citas y notas y se sincronizan solos al volver la señal.";
  return {
    titulo,
    detalle: `${detalle} Las devoluciones y las fotos quedan como pendientes hasta que haya conexión; las firmas y MO Conecta sí la necesitan.`,
  };
}
