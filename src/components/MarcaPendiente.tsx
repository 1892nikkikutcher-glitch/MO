"use client";

import { useSyncExternalStore } from "react";
import { estaPendienteDeEnvio, suscribirPendientesDeEnvio, type TipoPendiente } from "@/lib/pendientesDeEnvio";

export const EXPLICACION_PENDIENTE = "Todavía no llega al servidor. Se envía solo cuando vuelva la conexión.";

/** ¿Este pago o cita sigue guardado solo en este dispositivo? */
export function useEstaPendiente(tipo: TipoPendiente, id: string): boolean {
  return useSyncExternalStore(
    suscribirPendientesDeEnvio,
    () => estaPendienteDeEnvio(tipo, id),
    () => false
  );
}

/** Etiqueta «Pendiente de enviar» junto a un pago o una cita. `compacta` deja solo el reloj de arena, para las tarjetas
 * angostas de la agenda. No ocupa lugar cuando no hay nada pendiente. */
export default function MarcaPendiente({
  tipo,
  id,
  compacta = false,
  className = "",
}: {
  tipo: TipoPendiente;
  id: string;
  compacta?: boolean;
  className?: string;
}) {
  const pendiente = useEstaPendiente(tipo, id);
  if (!pendiente) return null;
  return (
    <span
      data-pendiente={tipo}
      role="status"
      aria-label="Pendiente de enviar"
      title={EXPLICACION_PENDIENTE}
      className={`inline-block whitespace-nowrap rounded-full border border-warning/50 bg-warning/10 font-semibold text-warning ${
        compacta ? "px-1 text-[9px]" : "px-2 py-0.5 text-[10px]"
      } ${className}`}
    >
      {compacta ? "⏳" : "⏳ Pendiente de enviar"}
    </span>
  );
}
