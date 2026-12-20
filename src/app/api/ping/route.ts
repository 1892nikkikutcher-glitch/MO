/** Latido de conexión del modo sin conexión (ver src/lib/estadoConexion.ts): responde vacío y sin guardar nada en caché,
 * para saber si de verdad se llega a internet — `navigator.onLine` solo sabe si el dispositivo tiene una red, no si esa
 * red sale a internet (un Wi-Fi sin salida o un módem trabado siguen diciendo "en línea"). No toca datos ni requiere
 * sesión. El service worker nunca intercepta `/api/`, así que siempre llega al servidor. */
export const dynamic = "force-dynamic";

const ENCABEZADOS = { "Cache-Control": "no-store, max-age=0" };

export function GET() {
  return new Response(null, { status: 204, headers: ENCABEZADOS });
}

export function HEAD() {
  return new Response(null, { status: 204, headers: ENCABEZADOS });
}
