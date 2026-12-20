"use client";

import { useSyncExternalStore } from "react";

/** Último desfase medido (ms; positivo = el dispositivo va adelantado). `null` = aún sin medir. Lo alimenta el latido de
 * `useEstadoConexion.ts`. */
let desfase: number | null = null;
const oyentes = new Set<() => void>();

export function registrarDesfaseDeReloj(ms: number | null): void {
  if (ms === desfase) return;
  desfase = ms;
  oyentes.forEach((o) => o());
}

function suscribir(escuchar: () => void): () => void {
  oyentes.add(escuchar);
  return () => oyentes.delete(escuchar);
}

export function useDesfaseDeReloj(): number | null {
  return useSyncExternalStore(suscribir, () => desfase, () => null);
}
