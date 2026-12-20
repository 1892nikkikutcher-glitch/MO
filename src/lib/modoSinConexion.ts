/** Modo sin conexión: decisiones puras sobre el service worker (ver scripts/sw-plantilla.js). Sin React ni
 * `window`, para probarlas directo.
 *
 * Mientras se valida en consultorios, el service worker es OPT-IN por dispositivo: se enciende abriendo
 * MO una vez con `?modo-sin-conexion=1` (queda en localStorage) y se apaga con `?modo-sin-conexion=0`.
 * Para encenderlo a todos se pone NEXT_PUBLIC_SW_POR_DEFECTO=1 en Vercel y se vuelve a publicar; para apagarlo
 * a todos, NEXT_PUBLIC_DESACTIVAR_SW=1 — cada dispositivo se desregistra solo la siguiente vez que abra MO. */

export const CLAVE_MODO_SIN_CONEXION = "mo:sin-conexion";
export const PARAM_MODO_SIN_CONEXION = "modo-sin-conexion";
export const CLAVE_INSTALAR_DESCARTADO = "mo:instalar-descartado";

export type AccionServiceWorker = "registrar" | "desregistrar" | "nada";

export interface EntradaDecision {
  /** `process.env.NODE_ENV === "production"` — en desarrollo los archivos no llevan huella y no se guarda nada. */
  produccion: boolean;
  /** Valor de `?modo-sin-conexion=` en la dirección actual (null si no viene). */
  parametro: string | null;
  /** Valor guardado en localStorage de este dispositivo (null si no hay). */
  valorLocal: string | null;
  /** NEXT_PUBLIC_SW_POR_DEFECTO === "1". */
  porDefecto: boolean;
  /** NEXT_PUBLIC_DESACTIVAR_SW === "1" — interruptor de emergencia, gana a todo. */
  desactivadoPorBuild: boolean;
}

export interface Decision {
  accion: AccionServiceWorker;
  /** Valor que hay que guardar en localStorage (solo cuando la persona lo pidió con el parámetro). */
  guardar: "1" | "0" | null;
}

export function decidirServiceWorker(e: EntradaDecision): Decision {
  if (!e.produccion) return { accion: "nada", guardar: null };
  if (e.desactivadoPorBuild) return { accion: "desregistrar", guardar: null };
  const pedido = e.parametro === "1" || e.parametro === "0" ? e.parametro : null;
  const efectivo = pedido ?? (e.valorLocal === "1" || e.valorLocal === "0" ? e.valorLocal : null) ?? (e.porDefecto ? "1" : null);
  const guardar = pedido;
  if (efectivo === "1") return { accion: "registrar", guardar };
  if (efectivo === "0") return { accion: "desregistrar", guardar };
  return { accion: "nada", guardar };
}

/** Quita `?modo-sin-conexion=...` de la dirección para que no se quede pegado al compartirla o al recargar. */
export function direccionSinParametro(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(PARAM_MODO_SIN_CONEXION);
  return url.pathname + (url.search || "") + url.hash;
}

/** ¿Este dispositivo tiene encendido el modo sin conexión? Misma regla que `decidirServiceWorker` (parámetro
 * aparte): lo usa la precarga de expedientes para no gastar lecturas ni espacio en dispositivos que no lo piden. */
export function modoSinConexionEncendido(e: Pick<EntradaDecision, "valorLocal" | "porDefecto" | "desactivadoPorBuild">): boolean {
  return decidirServiceWorker({ ...e, produccion: true, parametro: null }).accion === "registrar";
}
