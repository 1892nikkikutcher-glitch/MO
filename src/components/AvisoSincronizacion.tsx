"use client";

import { useEffect, useRef, useState } from "react";
import { faseDelAviso, textoSinConexion, type FaseAviso } from "@/lib/estadoConexion";
import { useEstadoConexion } from "@/lib/useEstadoConexion";

const MS_AVISO_LISTO = 4000;

/** Aviso arriba, visible en toda la app: sin conexión (con la hora de la última conexión y si hay cambios solo en este
 * dispositivo), sincronizando, y "todo sincronizado" unos segundos al terminar. Va pegajoso y EN el flujo de la página:
 * empuja el contenido en vez de tapar la barra superior, cuyos botones (nuevo paciente, cerrar sesión) se necesitan
 * justo sin conexión. Se alimenta del latido real contra el servidor (ver `estadoConexion.ts`), no solo de
 * `navigator.onLine`. Las Notas de Evolución tienen su propio indicador de guardado, más detallado. */
export default function AvisoSincronizacion() {
  const estado = useEstadoConexion();
  const fase = faseDelAviso(estado);
  const [listo, setListo] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  const faseAnterior = useRef<FaseAviso>(null);

  // "Todo sincronizado" solo cuando se venía de sin conexión o sincronizando — no al abrir la app.
  useEffect(() => {
    const venia = faseAnterior.current;
    faseAnterior.current = fase;
    if (fase === null && venia !== null) {
      setListo(true);
      const t = setTimeout(() => setListo(false), MS_AVISO_LISTO);
      return () => clearTimeout(t);
    }
    if (fase !== null) setListo(false);
  }, [fase]);

  // Para que "hace 12 min" avance solo mientras no hay conexión.
  useEffect(() => {
    if (fase !== "sin-conexion") return;
    setAhora(Date.now());
    const t = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [fase]);

  if (fase === null && !listo) return null;

  const base =
    "sticky inset-x-0 top-0 z-[95] flex flex-col items-center justify-center gap-0.5 px-4 py-2 text-center text-xs font-semibold text-black print:hidden";

  if (fase === "sin-conexion") {
    const { titulo, detalle } = textoSinConexion(estado, ahora);
    return (
      <div role="status" data-aviso="sincronizacion" className={`${base} bg-warning`}>
        <span>{titulo}</span>
        <span className="font-normal">{detalle}</span>
      </div>
    );
  }
  if (fase === "sincronizando") {
    return (
      <div role="status" data-aviso="sincronizacion" className={`${base} bg-success`}>
        <span>{estado.reconectadoEn ? "Conexión restablecida — sincronizando cambios pendientes…" : "Sincronizando cambios…"}</span>
      </div>
    );
  }
  return (
    <div role="status" data-aviso="sincronizacion" className={`${base} bg-success`}>
      <span>Todo sincronizado ✓</span>
    </div>
  );
}
