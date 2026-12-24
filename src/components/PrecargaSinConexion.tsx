"use client";

import { useEffect, useRef } from "react";
import { db } from "@/lib/firebase";
import { usePatientData } from "@/context/PatientDataContext";
import { toISODate } from "@/lib/agendaHelpers";
import { CLAVE_MODO_SIN_CONEXION, modoSinConexionEncendido } from "@/lib/modoSinConexion";
import { pacientesAPrecargar, precargarExpedientes, tocaPrecargar } from "@/lib/precargaSinConexion";
import { useEstadoConexion } from "@/lib/useEstadoConexion";
import { useCambioDeModoSinConexion } from "@/lib/useCambioDeModoSinConexion";

const ESPERA_INICIAL_MS = 8_000;

/** No pinta nada: con el modo sin conexión encendido en este dispositivo, guarda en él los expedientes de quienes
 * tienen cita hoy y los próximos días (ver `precargaSinConexion.ts`). Corre unos segundos después de abrir MO, con
 * conexión, y se repite como máximo cada 30 minutos. */
export default function PrecargaSinConexion() {
  const { clinicUid, citas } = usePatientData();
  const { enLinea } = useEstadoConexion();
  const vuelta = useCambioDeModoSinConexion();
  const citasRef = useRef(citas);
  citasRef.current = citas;
  const enLineaRef = useRef(enLinea);
  enLineaRef.current = enLinea;
  const hayCitas = citas.length > 0;

  useEffect(() => {
    if (!clinicUid || !hayCitas || !enLinea) return;
    let valorLocal: string | null = null;
    try {
      valorLocal = localStorage.getItem(CLAVE_MODO_SIN_CONEXION);
    } catch {
      return;
    }
    const encendido = modoSinConexionEncendido({
      valorLocal,
      porDefecto: process.env.NEXT_PUBLIC_SW_POR_DEFECTO === "1",
      desactivadoPorBuild: process.env.NEXT_PUBLIC_DESACTIVAR_SW === "1",
    });
    if (!encendido) return;
    // Con "ahorro de datos" activo en el celular no se descarga nada de fondo.
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conexion?.saveData) return;

    const clave = `mo:precarga:${clinicUid}`;
    const ultima = Number(localStorage.getItem(clave)) || null;
    if (!tocaPrecargar(ultima, Date.now())) return;

    let cancelado = false;
    const t = setTimeout(async () => {
      const ids = pacientesAPrecargar(citasRef.current, toISODate(new Date()));
      if (ids.length === 0) return;
      const r = await precargarExpedientes({
        db,
        clinicUid,
        ids,
        seguir: () => !cancelado && enLineaRef.current,
      });
      // Solo se marca como hecha si no se interrumpió: si se fue la señal a medias, se reintenta al volver.
      if (!cancelado && enLineaRef.current && r.pacientes === ids.length) {
        try {
          localStorage.setItem(clave, String(Date.now()));
        } catch {
          // sin almacenamiento: se repetirá en la siguiente apertura
        }
      }
    }, ESPERA_INICIAL_MS);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [clinicUid, hayCitas, enLinea, vuelta]);

  return null;
}
