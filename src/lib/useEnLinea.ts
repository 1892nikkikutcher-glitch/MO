"use client";

import { useEffect, useState } from "react";

/** ¿Hay conexión ahora mismo? Se actualiza sola con los eventos `online`/`offline` del navegador. Arranca en
 * `true` (igual en el servidor y en el cliente) para no romper la hidratación; el valor real llega en el primer
 * efecto. Nota: `navigator.onLine` solo sabe si el dispositivo tiene una red, no si esa red llega a internet —
 * la detección real (con latido contra el servidor) es parte de la Fase 2 del modo sin conexión. */
export function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(true);

  useEffect(() => {
    setEnLinea(navigator.onLine);
    const alConectar = () => setEnLinea(true);
    const alDesconectar = () => setEnLinea(false);
    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alDesconectar);
    return () => {
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
    };
  }, []);

  return enLinea;
}

/** Texto estándar para lo que hoy solo funciona con conexión. */
export const MOTIVO_REQUIERE_CONEXION = "Requiere conexión a internet. Vuelve a intentarlo cuando regrese la señal.";
