"use client";

import { useEffect } from "react";
import { probarEscriturasPendientes } from "@/lib/escriturasPendientes";
import { existeMarcaDePendientes, quitarMarcaDePendientes } from "@/lib/limpiezaAlSalir";
import { useColaSinConexion } from "@/lib/useColaSinConexion";
import { enLineaAhora } from "@/lib/useEstadoConexion";

/** Cuando esta cuenta cerró sesión dejando cambios sin enviar, quedó una marca en el dispositivo que impide que otra
 * sesión borre la caché (y con ella esos cambios). Al volver a entrar con esta cuenta, la marca se retira en cuanto
 * todo se envió: con conexión, sin escrituras pendientes de Firestore y sin tareas pendientes en la cola. No pinta nada. */
export default function RetirarMarcaDePendientes({ uid }: { uid: string }) {
  const cola = useColaSinConexion();
  const tareasSinEnviar = cola.filter((t) => t.uid === uid && t.estado === "pendiente").length;

  useEffect(() => {
    if (!existeMarcaDePendientes(uid)) return;
    let cancelado = false;
    const revisar = async () => {
      if (cancelado || tareasSinEnviar > 0 || !enLineaAhora()) return;
      if (await probarEscriturasPendientes()) return;
      if (!cancelado) quitarMarcaDePendientes(uid);
    };
    void revisar();
    const reloj = setInterval(() => void revisar(), 5000);
    return () => {
      cancelado = true;
      clearInterval(reloj);
    };
  }, [uid, tareasSinEnviar]);

  return null;
}
