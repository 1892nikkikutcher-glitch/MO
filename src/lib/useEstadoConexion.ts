"use client";

import { useSyncExternalStore } from "react";
import {
  crearEstadoConexion,
  ESTADO_INICIAL,
  type EstadoConexion,
  type FabricaEstadoConexion,
} from "@/lib/estadoConexion";
import { probarEscriturasPendientes } from "@/lib/escriturasPendientes";
import { calcularDesfaseDeReloj } from "@/lib/relojDelServidor";
import { registrarDesfaseDeReloj } from "@/lib/useRelojDelServidor";

const CLAVE_ULTIMA_CONEXION = "mo:ultima-conexion";
const PLAZO_LATIDO_MS = 6_000;

async function latidoReal(): Promise<boolean> {
  const controlador = new AbortController();
  const corte = setTimeout(() => controlador.abort(), PLAZO_LATIDO_MS);
  try {
    // Con el parámetro y `no-store` ningún caché (navegador, service worker o intermediario) puede contestar por el servidor.
    const inicio = Date.now();
    const r = await fetch(`/api/ping?t=${inicio}`, { cache: "no-store", signal: controlador.signal });
    // La hora del servidor viene en la propia respuesta: sirve para avisar si el reloj de este dispositivo está mal.
    if (r.ok || r.status === 204) registrarDesfaseDeReloj(calcularDesfaseDeReloj(inicio, Date.now(), r.headers.get("date")));
    return r.ok || r.status === 204;
  } catch {
    return false;
  } finally {
    clearTimeout(corte);
  }
}

let fabrica: FabricaEstadoConexion | null = null;

function obtenerFabrica(): FabricaEstadoConexion {
  if (fabrica) return fabrica;
  fabrica = crearEstadoConexion({
    ping: latidoReal,
    probarPendientes: probarEscriturasPendientes,
    ahora: () => Date.now(),
    navegadorEnLinea: navigator.onLine,
    leerUltimaConexion: () => {
      try {
        const n = Number(localStorage.getItem(CLAVE_ULTIMA_CONEXION));
        return Number.isFinite(n) && n > 0 ? n : null;
      } catch {
        return null;
      }
    },
    guardarUltimaConexion: (ms) => {
      try {
        localStorage.setItem(CLAVE_ULTIMA_CONEXION, String(ms));
      } catch {
        // Modo privado o almacenamiento lleno: solo se pierde la hora de última conexión entre sesiones.
      }
    },
  });
  window.addEventListener("offline", () => fabrica?.alDesconectarseElNavegador());
  window.addEventListener("online", () => fabrica?.revisarAhora());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") fabrica?.revisarAhora();
  });
  return fabrica;
}

// Funciones a nivel de módulo (estables): si `subscribe` cambiara en cada render, React se daría de baja y volvería a
// suscribir cada vez, y el latido arrancaría de cero.
function suscribir(escuchar: () => void): () => void {
  return obtenerFabrica().subscribe(escuchar);
}
const instantanea = () => obtenerFabrica().getSnapshot();
const servidor = () => ESTADO_INICIAL;

/** Estado de conexión y sincronización de este dispositivo; un solo latido compartido por toda la app. */
export function useEstadoConexion(): EstadoConexion {
  return useSyncExternalStore(suscribir, instantanea, servidor);
}

/** ¿Hay conexión ahora? Para decisiones puntuales fuera de React (por ejemplo, subir o guardar en la cola). */
export function enLineaAhora(): boolean {
  if (typeof window === "undefined") return true;
  return obtenerFabrica().getSnapshot().enLinea;
}
