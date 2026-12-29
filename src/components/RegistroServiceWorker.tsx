"use client";

import { useEffect, useRef, useState } from "react";
import {
  CLAVE_INSTALAR_DESCARTADO,
  CLAVE_MODO_SIN_CONEXION,
  PARAM_MODO_SIN_CONEXION,
  decidirServiceWorker,
  direccionSinParametro,
} from "@/lib/modoSinConexion";
import { useCambioDeModoSinConexion } from "@/lib/useCambioDeModoSinConexion";

/** Evento que Chrome (Android) lanza cuando MO se puede instalar en la pantalla de inicio. */
interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const HORA_MS = 60 * 60 * 1000;

function leerLocal(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardarLocal(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Modo privado o almacenamiento lleno: se sigue sin guardar la preferencia.
  }
}

async function desregistrarTodo() {
  try {
    const registros = await navigator.serviceWorker.getRegistrations();
    // El de las alertas (sw-avisos.js) no es parte del modo sin conexión: se queda.
    await Promise.all(registros.filter((r) => !r.active?.scriptURL.endsWith("/sw-avisos.js")).map((r) => r.unregister()));
    const nombres = await caches.keys();
    await Promise.all(nombres.filter((n) => n.startsWith("mo-")).map((n) => caches.delete(n)));
  } catch {
    // Sin permiso o sin soporte: no hay nada que limpiar.
  }
}

/** Registra el service worker del modo sin conexión, avisa cuando hay una versión nueva (sin actualizar sola
 * a media consulta) y ofrece instalar MO en el dispositivo. No dibuja nada si no hay nada que decir. */
export default function RegistroServiceWorker() {
  const [esperando, setEsperando] = useState<ServiceWorker | null>(null);
  const [instalar, setInstalar] = useState<EventoInstalar | null>(null);
  const pidioActualizar = useRef(false);
  // Sube cuando se enciende o apaga desde la pantalla «Sin conexión»: el efecto se repite sin recargar.
  const vuelta = useCambioDeModoSinConexion();

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const url = new URL(window.location.href);
    const decision = decidirServiceWorker({
      produccion: process.env.NODE_ENV === "production",
      parametro: url.searchParams.get(PARAM_MODO_SIN_CONEXION),
      valorLocal: leerLocal(CLAVE_MODO_SIN_CONEXION),
      porDefecto: process.env.NEXT_PUBLIC_SW_POR_DEFECTO === "1",
      desactivadoPorBuild: process.env.NEXT_PUBLIC_DESACTIVAR_SW === "1",
    });
    if (decision.guardar) guardarLocal(CLAVE_MODO_SIN_CONEXION, decision.guardar);
    if (url.searchParams.has(PARAM_MODO_SIN_CONEXION)) {
      window.history.replaceState(null, "", direccionSinParametro(window.location.href));
    }
    if (decision.accion === "desregistrar") {
      void desregistrarTodo();
      return;
    }
    if (decision.accion !== "registrar") return;

    let cancelado = false;
    let reloj: ReturnType<typeof setInterval> | undefined;
    let alVolver: (() => void) | undefined;

    function vigilar(registro: ServiceWorkerRegistration) {
      if (registro.waiting && navigator.serviceWorker.controller) setEsperando(registro.waiting);
      registro.addEventListener("updatefound", () => {
        const nuevo = registro.installing;
        if (!nuevo) return;
        nuevo.addEventListener("statechange", () => {
          // Con un controlador ya activo, "installed" significa versión nueva esperando. La primera instalación
          // (sin controlador) no se avisa: no hay nada que actualizar.
          if (nuevo.state === "installed" && navigator.serviceWorker.controller) setEsperando(nuevo);
        });
      });
    }

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registro) => {
        if (cancelado) return;
        vigilar(registro);
        const buscar = () => void registro.update().catch(() => undefined);
        reloj = setInterval(buscar, HORA_MS);
        alVolver = () => {
          if (document.visibilityState === "visible") buscar();
        };
        document.addEventListener("visibilitychange", alVolver);
        // Si el service worker ya estaba activo pero no hay nada guardado, se le pide que guarde de nuevo.
        void navigator.serviceWorker.ready.then(async (listo) => {
          if (cancelado || (await caches.match("/", { cacheName: "mo-paginas" }))) return;
          listo.active?.postMessage({ type: "PRECACHEAR" });
        });
        // Pide que el navegador NO borre lo guardado cuando falte espacio (Chrome lo concede a apps instaladas).
        void navigator.storage?.persist?.().catch(() => undefined);
      })
      .catch((err) => console.error("[MO] No se pudo registrar el modo sin conexión:", err));

    const alCambiarControlador = () => {
      // Solo se recarga si la persona tocó "Actualizar"; la primera toma de control (claim) no debe recargar.
      if (pidioActualizar.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", alCambiarControlador);

    const alOfrecerInstalar = (e: Event) => {
      e.preventDefault();
      if (leerLocal(CLAVE_INSTALAR_DESCARTADO) === "1") return;
      setInstalar(e as EventoInstalar);
    };
    window.addEventListener("beforeinstallprompt", alOfrecerInstalar);
    const alInstalar = () => setInstalar(null);
    window.addEventListener("appinstalled", alInstalar);

    return () => {
      cancelado = true;
      if (reloj) clearInterval(reloj);
      if (alVolver) document.removeEventListener("visibilitychange", alVolver);
      navigator.serviceWorker.removeEventListener("controllerchange", alCambiarControlador);
      window.removeEventListener("beforeinstallprompt", alOfrecerInstalar);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, [vuelta]);

  function actualizar() {
    if (!esperando) return;
    pidioActualizar.current = true;
    esperando.postMessage({ type: "SKIP_WAITING" });
  }

  async function instalarAhora() {
    if (!instalar) return;
    await instalar.prompt();
    const { outcome } = await instalar.userChoice;
    if (outcome === "dismissed") guardarLocal(CLAVE_INSTALAR_DESCARTADO, "1");
    setInstalar(null);
  }

  function ahoraNo() {
    guardarLocal(CLAVE_INSTALAR_DESCARTADO, "1");
    setInstalar(null);
  }

  if (!esperando && !instalar) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-[96] mx-auto flex max-w-md flex-col gap-2 rounded-xl border border-accent/50 bg-modal-solid px-4 py-3 shadow-[0_8px_30px_-10px_rgba(0,0,0,0.6)] print:hidden"
    >
      {esperando ? (
        <>
          <p className="text-xs text-ink/80">
            Hay una versión nueva de MO. Actualiza cuando termines lo que estás haciendo; tus cambios pendientes no se pierden.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={actualizar}
              className="min-h-[40px] rounded-lg border border-accent/60 bg-accent/10 px-4 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
            >
              Actualizar ahora
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-ink/80">
            Instala MO en este dispositivo: se abre como una app, sin la barra del navegador, y guarda lo necesario para
            seguir trabajando sin internet.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={ahoraNo}
              className="min-h-[40px] rounded-lg border border-edge/20 px-4 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
            >
              Ahora no
            </button>
            <button
              type="button"
              onClick={() => void instalarAhora()}
              className="min-h-[40px] rounded-lg border border-accent/60 bg-accent/10 px-4 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
            >
              Instalar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
