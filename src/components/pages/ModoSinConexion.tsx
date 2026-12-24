"use client";

import { useCallback, useEffect, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { auth } from "@/lib/firebase";
import { CLAVE_MODO_SIN_CONEXION, modoSinConexionEncendido } from "@/lib/modoSinConexion";
import { avisarCambioDeModoSinConexion } from "@/lib/useCambioDeModoSinConexion";
import { probarEscriturasPendientes } from "@/lib/escriturasPendientes";
import { enLineaAhora } from "@/lib/useEstadoConexion";
import { useColaSinConexion } from "@/lib/useColaSinConexion";
import {
  listoParaTrabajarSinConexion,
  revisarDispositivo,
  textoDeDiagnostico,
  type EstadoRevision,
  type SenalesDelDispositivo,
} from "@/lib/estadoDispositivoPuro";

const INTERVALO_MS = 4000;

const desactivadoPorBuild = process.env.NEXT_PUBLIC_DESACTIVAR_SW === "1";

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function versionDelServiceWorker(): Promise<string | null> {
  const controlador = navigator.serviceWorker?.controller;
  if (!controlador) return Promise.resolve(null);
  return new Promise((resolver) => {
    const alResponder = (e: MessageEvent) => {
      if (e.data?.type !== "VERSION") return;
      terminar(String(e.data.version));
    };
    const terminar = (v: string | null) => {
      clearTimeout(plazo);
      navigator.serviceWorker.removeEventListener("message", alResponder);
      resolver(v);
    };
    const plazo = setTimeout(() => terminar(null), 1500);
    navigator.serviceWorker.addEventListener("message", alResponder);
    controlador.postMessage({ type: "VERSION" });
  });
}

async function juntarSenales(clinicUid: string | null, tareasSinEnviar: number): Promise<SenalesDelDispositivo> {
  const soporta = "serviceWorker" in navigator && typeof caches !== "undefined";
  const [paginaGuardada, version, protegido, espacio, escrituras] = await Promise.all([
    soporta ? caches.match("/", { cacheName: "mo-paginas" }).then((r) => !!r).catch(() => false) : Promise.resolve(false),
    soporta ? versionDelServiceWorker() : Promise.resolve(null),
    navigator.storage?.persisted?.().catch(() => null) ?? Promise.resolve(null),
    navigator.storage?.estimate?.().catch(() => null) ?? Promise.resolve(null),
    probarEscriturasPendientes(),
  ]);
  const aMB = (bytes: number | undefined) => (typeof bytes === "number" ? Math.round(bytes / (1024 * 1024)) : null);
  return {
    soportaServiceWorker: soporta,
    modoEncendido: modoSinConexionEncendido({
      valorLocal: leer(CLAVE_MODO_SIN_CONEXION),
      porDefecto: process.env.NEXT_PUBLIC_SW_POR_DEFECTO === "1",
      desactivadoPorBuild,
    }),
    controlado: soporta && !!navigator.serviceWorker.controller,
    paginaGuardada,
    version,
    almacenamientoProtegido: protegido,
    instaladaComoApp: window.matchMedia("(display-mode: standalone)").matches,
    ultimaPrecarga: Number(leer(`mo:precarga:${clinicUid}`)) || null,
    usadoMB: aMB(espacio?.usage),
    disponibleMB: aMB(espacio?.quota),
    enLinea: enLineaAhora(),
    tareasSinEnviar,
    escriturasPendientes: escrituras,
  };
}

const MARCA: Record<EstadoRevision, { signo: string; clase: string; texto: string }> = {
  bien: { signo: "✓", clase: "text-success", texto: "Bien" },
  falta: { signo: "✗", clase: "text-danger", texto: "Falta" },
  aviso: { signo: "!", clase: "text-warning", texto: "Recomendado" },
};

/** Ajustes del modo sin conexión de ESTE dispositivo: encenderlo, revisar que quedó listo y copiar un diagnóstico.
 * Visible para todos los roles: recepción es quien usa el celular. */
export default function ModoSinConexion() {
  const { clinicUid } = usePatientData();
  const cola = useColaSinConexion();
  const tareasSinEnviar = cola.filter((t) => t.uid === auth.currentUser?.uid && t.estado === "pendiente").length;
  const [senales, setSenales] = useState<SenalesDelDispositivo | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [textoManual, setTextoManual] = useState("");
  const [sinProteger, setSinProteger] = useState(false);

  const refrescar = useCallback(async () => {
    setSenales(await juntarSenales(clinicUid, tareasSinEnviar));
  }, [clinicUid, tareasSinEnviar]);

  useEffect(() => {
    void refrescar();
    const reloj = setInterval(() => void refrescar(), INTERVALO_MS);
    return () => clearInterval(reloj);
  }, [refrescar]);

  const cambiarModo = (encender: boolean) => {
    try {
      localStorage.setItem(CLAVE_MODO_SIN_CONEXION, encender ? "1" : "0");
    } catch {
      return;
    }
    avisarCambioDeModoSinConexion();
    void refrescar();
  };

  const proteger = async () => {
    const concedido = await navigator.storage?.persist?.().catch(() => false);
    setSinProteger(!concedido);
    void refrescar();
  };

  const copiar = async () => {
    if (!senales) return;
    const texto = textoDeDiagnostico(senales, Date.now(), navigator.userAgent);
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      setTextoManual(texto);
    }
  };

  if (!senales) return <p className="text-sm text-ink/50">Revisando este dispositivo…</p>;

  const listo = listoParaTrabajarSinConexion(senales);
  const botonSecundario =
    "min-h-[44px] rounded-lg border border-edge/20 px-4 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface disabled:opacity-50";

  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-2xl border border-edge/10 bg-surface p-5">
        <p data-sin-conexion="resumen" role="status" className={`text-lg font-semibold ${listo ? "text-success" : "text-ink"}`}>
          {listo ? "Este dispositivo está listo para trabajar sin internet." : "Este dispositivo todavía no está listo para trabajar sin internet."}
        </p>
        <p className="mt-1 text-sm text-ink/60">
          El ajuste es solo de este aparato. Enciéndelo en los equipos de tu consultorio, no en computadoras prestadas o
          públicas, porque guarda datos de pacientes (se borran al cerrar sesión cuando no queda nada por enviar).
        </p>
        {desactivadoPorBuild ? (
          <p className="mt-3 text-sm text-warning">El modo sin conexión está desactivado por el momento.</p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {senales.modoEncendido ? (
              <button type="button" onClick={() => cambiarModo(false)} disabled={!senales.enLinea} className={botonSecundario}>
                Apagar en este dispositivo
              </button>
            ) : (
              <button
                type="button"
                onClick={() => cambiarModo(true)}
                disabled={!senales.enLinea || !senales.soportaServiceWorker}
                className="min-h-[44px] rounded-lg bg-accent px-5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                Encender en este dispositivo
              </button>
            )}
          </div>
        )}
        {!senales.enLinea && (
          <p className="mt-2 text-xs text-ink/50">Sin conexión no se puede cambiar este ajuste.</p>
        )}
      </section>

      <section className="rounded-2xl border border-edge/10 bg-surface p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Revisión de este dispositivo</h2>
        <ul className="mt-3 space-y-3">
          {revisarDispositivo(senales, Date.now()).map((r) => (
            <li key={r.id} data-revision={r.id} data-estado={r.estado} className="flex gap-3">
              <span aria-label={MARCA[r.estado].texto} className={`w-4 shrink-0 text-center font-bold ${MARCA[r.estado].clase}`}>
                {MARCA[r.estado].signo}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{r.titulo}</span>
                <span className="block text-xs text-ink/60">{r.detalle}</span>
              </span>
            </li>
          ))}
        </ul>
        {senales.modoEncendido && senales.almacenamientoProtegido === false && (
          <div className="mt-4">
            <button type="button" onClick={() => void proteger()} className={botonSecundario}>
              Proteger
            </button>
            {sinProteger && (
              <p className="mt-2 text-xs text-ink/60">
                El navegador todavía no lo concede. Instala MO en la pantalla de inicio, úsala desde el ícono y vuelve a
                intentar.
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-edge/10 bg-surface p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Pruébalo antes de confiar en él</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink/70">
          <li>Con internet, abre MO y revisa que arriba diga que está listo.</li>
          <li>Pon el teléfono en modo avión.</li>
          <li>Cierra MO por completo y ábrela de nuevo desde su ícono.</li>
          <li>Abre el expediente de un paciente de prueba con cita hoy y agrega una foto.</li>
          <li>Quita el modo avión y espera a que diga «Todo sincronizado».</li>
        </ol>
        <p className="mt-3 text-xs text-ink/60">
          En teléfonos Xiaomi el ahorro de batería puede cerrar la app: en Ajustes → Aplicaciones → Chrome (o MO) → Ahorro
          de batería, elige «Sin restricciones». Los nombres cambian un poco según la versión del teléfono.
        </p>
        <button type="button" onClick={() => void copiar()} className={`mt-4 ${botonSecundario}`}>
          {copiado ? "Diagnóstico copiado ✓" : "Copiar diagnóstico"}
        </button>
        <p className="mt-2 text-xs text-ink/50">No incluye datos de pacientes ni de tu cuenta.</p>
        {textoManual && (
          <textarea
            readOnly
            value={textoManual}
            rows={10}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Diagnóstico para copiar"
            className="mt-2 w-full rounded-lg border border-edge/15 bg-inset p-3 text-xs text-ink"
          />
        )}
      </section>
    </div>
  );
}
