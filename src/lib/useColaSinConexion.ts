"use client";

import { useMemo, useSyncExternalStore } from "react";
import { COLA_VACIA, leerCola, suscribirCola } from "@/lib/colaSinConexion";
import { esDeEstaCuenta, resumirCola, type ResumenDeCola, type TareaCola } from "@/lib/colaSinConexionPuro";

const servidor = () => COLA_VACIA;

/** Lo que espera en la cola de este dispositivo (todas las cuentas). Para saber qué es de la cuenta actual, usa `useColaDeEstaCuenta`. */
export function useColaSinConexion(): readonly TareaCola[] {
  return useSyncExternalStore(suscribirCola, leerCola, servidor);
}

/** La cola filtrada a esta cuenta y clínica, con su resumen. */
export function useColaDeEstaCuenta(clinicUid: string | null | undefined, uid: string | null | undefined) {
  const todas = useColaSinConexion();
  return useMemo(() => {
    const tareas = todas.filter((t) => esDeEstaCuenta(t, clinicUid, uid));
    return { tareas, resumen: resumirCola(tareas) as ResumenDeCola };
  }, [todas, clinicUid, uid]);
}
