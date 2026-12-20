"use client";

import { relojDesfasado, textoDuracion } from "@/lib/relojDelServidor";
import { useDesfaseDeReloj } from "@/lib/useRelojDelServidor";

/** Avisa cuando la hora de este dispositivo se aleja del servidor. Con varios dispositivos, una hora mal puesta manda
 * cobros y citas al día equivocado. No bloquea nada: solo dice qué pasa y cómo arreglarlo. */
export default function AvisoRelojDesfasado() {
  const desfase = useDesfaseDeReloj();
  if (!relojDesfasado(desfase) || desfase === null) return null;
  const adelantado = desfase > 0;
  return (
    <div
      role="alert"
      data-aviso="reloj"
      className="sticky inset-x-0 top-0 z-[94] flex flex-col items-center justify-center gap-0.5 bg-warning px-4 py-2 text-center text-xs font-semibold text-black print:hidden"
    >
      <span>
        La hora de este dispositivo va {adelantado ? "adelantada" : "atrasada"} {textoDuracion(desfase)}.
      </span>
      <span className="font-normal">
        Los cobros, citas y recetas se fechan con esa hora y pueden caer en el día equivocado del corte de caja. Activa «Fecha y
        hora automáticas» en los ajustes del dispositivo.
      </span>
    </div>
  );
}
