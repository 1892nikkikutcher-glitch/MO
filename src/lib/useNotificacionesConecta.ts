"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { marcarNotificacionLeidaApi } from "./conectaApi";
import { ordenarNotificaciones, rutaNotificaciones, sinLeer, type NotificacionConecta } from "./notificacionesConecta";

/** Avisos de la campana: solo lectura en tiempo real de la bandeja personal (la crea el servidor). Marcar como leído
 * pasa por la API —MO Conecta nunca escribe directo— y se refleja de inmediato en pantalla. */
export function useNotificacionesConecta(uid: string): {
  notificaciones: NotificacionConecta[];
  sinLeer: number;
  marcarLeida: (id: string) => Promise<void>;
} {
  const [crudas, setCrudas] = useState<NotificacionConecta[]>([]);
  const [leidasAhora, setLeidasAhora] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      collection(db, rutaNotificaciones(uid)),
      (snap) => setCrudas(snap.docs.map((d) => d.data() as NotificacionConecta)),
      (err) => console.error("No se pudieron leer los avisos de MO Conecta", err)
    );
  }, [uid]);

  const notificaciones = useMemo(
    () => ordenarNotificaciones(crudas.map((n) => (leidasAhora.has(n.id) ? { ...n, leida: true } : n))),
    [crudas, leidasAhora]
  );

  const marcarLeida = useCallback(async (id: string) => {
    setLeidasAhora((prev) => new Set(prev).add(id));
    try {
      await marcarNotificacionLeidaApi(id);
    } catch (err) {
      console.error("No se pudo marcar el aviso como leído", err);
    }
  }, []);

  return { notificaciones, sinLeer: sinLeer(notificaciones), marcarLeida };
}
