"use client";

import { useEstadoConexion } from "@/lib/useEstadoConexion";

/** ¿Hay conexión ahora mismo? Sale del latido contra el servidor (`/api/ping`), no solo de `navigator.onLine`: un
 * Wi-Fi sin salida a internet cuenta como "sin conexión". Arranca en `true` (igual en el servidor y en el cliente)
 * para no romper la hidratación; el valor real llega después del primer efecto. Ver `estadoConexion.ts`. */
export function useEnLinea(): boolean {
  return useEstadoConexion().enLinea;
}

/** Texto estándar para lo que hoy solo funciona con conexión. */
export const MOTIVO_REQUIERE_CONEXION = "Requiere conexión a internet. Vuelve a intentarlo cuando regrese la señal.";
