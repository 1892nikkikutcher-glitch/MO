"use client";

import { useEffect, useMemo, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { mezclarFotosPendientes, type FotosVisibles, type TareaFoto } from "@/lib/colaSinConexionPuro";
import { fotosVacias } from "@/lib/patientData";
import { useColaDeEstaCuenta } from "@/lib/useColaSinConexion";

/** Direcciones locales (blob:) para ver las fotos que esperan conexión en este dispositivo. Se crean y se liberan solas. */
function useUrlsLocales(fotos: TareaFoto[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const clave = fotos.map((t) => t.id).join("|");
  useEffect(() => {
    const creadas: Record<string, string> = {};
    for (const t of fotos) creadas[t.id] = URL.createObjectURL(t.blob);
    setUrls(creadas);
    return () => Object.values(creadas).forEach((u) => URL.revokeObjectURL(u));
    // La lista cambia de identidad en cada lectura de la cola; lo que importa es QUÉ fotos hay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return urls;
}

/** Las fotos del expediente de un paciente MÁS las que esperan conexión en este dispositivo (marcadas `pendiente`). Solo
 * para mostrarlas: nunca se guardan así — su dirección es local. Las que ya subieron salen del expediente como siempre. */
export function useFotosConPendientes(patientId: string): FotosVisibles {
  const { fotosPorPaciente, clinicUid, miUid } = usePatientData();
  const { tareas } = useColaDeEstaCuenta(clinicUid, miUid);
  const tareasFoto = useMemo(
    () => tareas.filter((t): t is TareaFoto => t.tipo === "foto" && t.patientId === patientId && t.estado === "pendiente"),
    [tareas, patientId]
  );
  const urls = useUrlsLocales(tareasFoto);
  const delServidor = fotosPorPaciente[patientId] ?? fotosVacias;
  return useMemo(
    () => mezclarFotosPendientes(delServidor, tareasFoto, patientId, (t) => urls[t.id] ?? ""),
    [delServidor, tareasFoto, patientId, urls]
  );
}
