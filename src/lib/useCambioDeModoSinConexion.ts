"use client";

import { useEffect, useState } from "react";

const EVENTO = "mo:modo-sin-conexion-cambiado";

/** Avisa a quienes dependen del modo sin conexión (registro del service worker, precarga) que se acaba de encender o
 * apagar en este dispositivo, para que actúen sin recargar la página. */
export function avisarCambioDeModoSinConexion() {
  window.dispatchEvent(new Event(EVENTO));
}

/** Número que sube cada vez que cambia el modo: se pone en las dependencias de un efecto para que se repita. */
export function useCambioDeModoSinConexion(): number {
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    const alCambiar = () => setVuelta((v) => v + 1);
    window.addEventListener(EVENTO, alCambiar);
    return () => window.removeEventListener(EVENTO, alCambiar);
  }, []);
  return vuelta;
}
