/** ¿Este dispositivo quedó listo para trabajar sin internet? (modo sin conexión, fase 6). Solo lógica: las señales las
 * junta `ModoSinConexion.tsx`. El diagnóstico que se copia no lleva datos de pacientes ni de la cuenta. */

export type SenalesDelDispositivo = {
  soportaServiceWorker: boolean;
  modoEncendido: boolean;
  /** La página ya está controlada por el service worker (sin eso no abre sin internet). */
  controlado: boolean;
  /** La pantalla principal está guardada en la caché. */
  paginaGuardada: boolean;
  version: string | null;
  /** `navigator.storage.persisted()`; null si el navegador no lo informa. */
  almacenamientoProtegido: boolean | null;
  instaladaComoApp: boolean;
  /** Última vez que se guardaron los expedientes de las citas próximas (ms) o null. */
  ultimaPrecarga: number | null;
  usadoMB: number | null;
  disponibleMB: number | null;
  enLinea: boolean;
  /** Devoluciones y fotos en la cola que aún no se envían. */
  tareasSinEnviar: number;
  /** Cambios de Firestore que el servidor no ha confirmado. */
  escriturasPendientes: boolean;
};

export type EstadoRevision = "bien" | "falta" | "aviso";

export type Revision = { id: string; titulo: string; estado: EstadoRevision; detalle: string };

const HORA = 60 * 60 * 1000;

export function textoHace(ms: number, ahora: number): string {
  const dif = Math.max(0, ahora - ms);
  if (dif < 60 * 1000) return "hace unos segundos";
  if (dif < HORA) return `hace ${Math.floor(dif / 60000)} min`;
  if (dif < 48 * HORA) return `hace ${Math.floor(dif / HORA)} h`;
  return `hace ${Math.floor(dif / (24 * HORA))} días`;
}

/** Lo indispensable para que MO abra sin internet. El resto son recomendaciones. */
export function listoParaTrabajarSinConexion(s: SenalesDelDispositivo): boolean {
  return s.soportaServiceWorker && s.modoEncendido && s.controlado && s.paginaGuardada;
}

export function revisarDispositivo(s: SenalesDelDispositivo, ahora: number): Revision[] {
  if (!s.soportaServiceWorker) {
    return [
      {
        id: "navegador",
        titulo: "Navegador",
        estado: "falta",
        detalle: "Este navegador no permite trabajar sin conexión. En Android usa Chrome y no abras MO en modo incógnito.",
      },
    ];
  }
  const revisiones: Revision[] = [
    {
      id: "modo",
      titulo: "Modo sin conexión",
      estado: s.modoEncendido ? "bien" : "falta",
      detalle: s.modoEncendido ? "Encendido en este dispositivo." : "Apagado en este dispositivo.",
    },
  ];
  if (!s.modoEncendido) return revisiones;

  const guardada = s.controlado && s.paginaGuardada;
  revisiones.push({
    id: "aplicacion",
    titulo: "Aplicación guardada",
    estado: guardada ? "bien" : "falta",
    detalle: guardada
      ? "MO ya puede abrirse sin internet."
      : "Todavía se está guardando. Déjala abierta con internet uno o dos minutos; si no cambia, ciérrala y ábrela de nuevo.",
  });
  revisiones.push({
    id: "almacenamiento",
    titulo: "Almacenamiento protegido",
    estado: s.almacenamientoProtegido === true ? "bien" : "aviso",
    detalle:
      s.almacenamientoProtegido === true
        ? "El teléfono no borrará lo guardado si le falta espacio."
        : "El teléfono podría borrar lo guardado si le falta espacio. Instala MO y toca «Proteger».",
  });
  revisiones.push({
    id: "instalada",
    titulo: "Instalada como app",
    estado: s.instaladaComoApp ? "bien" : "aviso",
    detalle: s.instaladaComoApp
      ? "La estás usando como app instalada."
      : "En Chrome: menú ⋮ → «Instalar app» o «Agregar a pantalla principal», y ábrela desde el ícono.",
  });
  const reciente = s.ultimaPrecarga !== null && ahora - s.ultimaPrecarga < 24 * HORA;
  revisiones.push({
    id: "expedientes",
    titulo: "Expedientes de las próximas citas",
    estado: reciente ? "bien" : "aviso",
    detalle:
      s.ultimaPrecarga === null
        ? "Aún no se guardan. Pasa solo, unos segundos después de abrir MO con internet, si hay citas hoy o en los próximos días."
        : `Guardados ${textoHace(s.ultimaPrecarga, ahora)}.`,
  });
  const pendientes = s.tareasSinEnviar > 0 || s.escriturasPendientes;
  revisiones.push({
    id: "pendientes",
    titulo: "Cambios por enviar",
    estado: pendientes ? "aviso" : "bien",
    detalle: pendientes
      ? `Hay cambios guardados solo en este dispositivo${s.tareasSinEnviar > 0 ? ` (${s.tareasSinEnviar} en la cola)` : ""}. Se envían con internet.`
      : "Todo está enviado.",
  });
  return revisiones;
}

/** Texto para pegar en un mensaje cuando algo no funciona. */
export function textoDeDiagnostico(s: SenalesDelDispositivo, ahora: number, agente: string): string {
  const si = (v: boolean | null) => (v === null ? "?" : v ? "sí" : "no");
  return [
    `MO · diagnóstico sin conexión · ${new Date(ahora).toISOString()}`,
    `Navegador: ${agente}`,
    `Service worker compatible: ${si(s.soportaServiceWorker)}`,
    `Modo encendido: ${si(s.modoEncendido)}`,
    `Página controlada: ${si(s.controlado)} · principal guardada: ${si(s.paginaGuardada)} · versión: ${s.version ?? "?"}`,
    `Almacenamiento protegido: ${si(s.almacenamientoProtegido)}`,
    `Instalada como app: ${si(s.instaladaComoApp)}`,
    `Espacio: ${s.usadoMB ?? "?"} MB usados de ${s.disponibleMB ?? "?"} MB`,
    `Última precarga: ${s.ultimaPrecarga === null ? "nunca" : textoHace(s.ultimaPrecarga, ahora)}`,
    `En línea: ${si(s.enLinea)} · en cola: ${s.tareasSinEnviar} · escrituras pendientes: ${si(s.escriturasPendientes)}`,
  ].join("\n");
}
