"use client";

import { useSyncExternalStore } from "react";
import { estaPendienteDeEnvio, suscribirPendientesDeEnvio, type TipoPendiente } from "@/lib/pendientesDeEnvio";
import { formatCurrency } from "@/lib/patientData";
import { fechaPagoAIso } from "@/lib/metas";
import type { PagoRealizado } from "@/lib/pagosRealizados";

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

/** ⏳ en una casilla que junta varios registros (un día de la vista de mes): aparece si alguno sigue sin enviar. */
export function MarcaPendienteGrupo({ tipo, ids }: { tipo: TipoPendiente; ids: readonly string[] }) {
  const cuantos = useSyncExternalStore(
    suscribirPendientesDeEnvio,
    () => ids.filter((id) => estaPendienteDeEnvio(tipo, id)).length,
    () => 0
  );
  if (cuantos === 0) return null;
  const texto = `${cuantos} ${cuantos === 1 ? "pendiente" : "pendientes"} de enviar`;
  return (
    <span data-pendiente={tipo} role="status" aria-label={texto} title={`${texto}. ${EXPLICACION_PENDIENTE}`} className="text-[10px] text-warning">
      ⏳
    </span>
  );
}

/** Aviso de los cortes de caja: cuántos cobros de ese día todavía no llegan al servidor. Los totales de este dispositivo
 * ya los suman (Firestore aplica aquí mismo lo que tiene en cola), así que otro equipo puede mostrar menos. */
export function AvisoCobrosSinEnviar({ pagos, fecha }: { pagos: readonly PagoRealizado[]; fecha: string }) {
  const delDia = pagos.filter((r) => fechaPagoAIso(r.pago.fecha) === fecha);
  const sinEnviar = () => delDia.filter((r) => estaPendienteDeEnvio("pago", r.id));
  const cuantos = useSyncExternalStore(suscribirPendientesDeEnvio, () => sinEnviar().length, () => 0);
  const monto = useSyncExternalStore(
    suscribirPendientesDeEnvio,
    () => sinEnviar().reduce((suma, r) => suma + (Number(r.pago.total) || 0), 0),
    () => 0
  );
  if (cuantos === 0) return null;
  return (
    <p role="status" data-pendiente="pago" className="mt-4 rounded-lg border border-warning/50 bg-warning/10 px-4 py-2.5 text-xs text-ink/80">
      <span className="font-semibold text-warning">
        ⏳ {cuantos} {cuantos === 1 ? "cobro" : "cobros"} por {formatCurrency(monto)} sin enviar.
      </span>{" "}
      Este dispositivo ya {cuantos === 1 ? "lo cuenta" : "los cuenta"} en los totales; otros equipos todavía no.
    </p>
  );
}
