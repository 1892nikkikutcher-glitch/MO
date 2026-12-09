"use client";

import { useEffect, useRef, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { formatoTamano } from "@/lib/respaldoClinica";
import {
  RespaldoCancelado,
  generarRespaldoClinica,
  listarArchivosClinica,
  type ProgresoRespaldo,
} from "@/lib/respaldoClinicaCliente";

/** Pasado este tamaño el ZIP se arma en la memoria del navegador y puede fallar en equipos justos. */
const TAMANO_AVISO_BYTES = 500 * 1024 * 1024;
const DIAS_AVISO_RESPALDO_VIEJO = 30;

const claveUltimoRespaldo = (clinicUid: string) => `mo:ultimoRespaldo:${clinicUid}`;

function diasDesde(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export default function RespaldoClinica() {
  const { miRol, clinicUid, clinicInfo } = usePatientData();
  const [incluyeArchivos, setIncluyeArchivos] = useState(true);
  const [archivos, setArchivos] = useState<{ total: number; bytes: number } | "calculando" | "error">("calculando");
  const [progreso, setProgreso] = useState<ProgresoRespaldo | null>(null);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<{ nombre: string; omitidos: number } | null>(null);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const canceladoRef = useRef(false);
  const descargando = progreso !== null;

  useEffect(() => {
    if (miRol !== "admin" || !clinicUid) return;
    setUltimo(localStorage.getItem(claveUltimoRespaldo(clinicUid)));
    let vigente = true;
    listarArchivosClinica(clinicUid)
      .then(({ archivos: lista }) => {
        if (vigente) setArchivos({ total: lista.length, bytes: lista.reduce((s, a) => s + a.size, 0) });
      })
      .catch(() => {
        if (vigente) setArchivos("error");
      });
    return () => {
      vigente = false;
    };
  }, [miRol, clinicUid]);

  if (miRol !== "admin") {
    return (
      <div className="rounded-2xl border border-edge/10 bg-surface p-10 text-center text-sm text-ink/50">
        Solo un administrador de la clínica puede descargar el respaldo.
      </div>
    );
  }

  const pesaMucho = typeof archivos === "object" && archivos.bytes > TAMANO_AVISO_BYTES;

  const descargar = async () => {
    if (!clinicUid || descargando) return;
    canceladoRef.current = false;
    setError("");
    setResultado(null);
    setProgreso({ texto: "Preparando el respaldo…" });
    try {
      const r = await generarRespaldoClinica({
        clinicaId: clinicUid,
        incluyeArchivos,
        alProgresar: setProgreso,
        cancelado: () => canceladoRef.current,
      });
      const url = URL.createObjectURL(r.blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = r.nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      // El navegador necesita un momento para empezar a guardar el archivo antes de soltar la dirección temporal.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      const ahora = new Date().toISOString();
      localStorage.setItem(claveUltimoRespaldo(clinicUid), ahora);
      setUltimo(ahora);
      setResultado({ nombre: r.nombre, omitidos: r.omitidos.length });
    } catch (e) {
      if (!(e instanceof RespaldoCancelado)) {
        setError(e instanceof Error ? e.message : "No se pudo descargar el respaldo.");
      }
    } finally {
      setProgreso(null);
    }
  };

  const viejo = ultimo ? diasDesde(ultimo) >= DIAS_AVISO_RESPALDO_VIEJO : false;

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Respaldo de tu clínica</h3>
          <p className="mt-2 text-sm text-ink/70">
            Descarga una copia de la información de {clinicInfo?.nombre || "tu clínica"} en tu computadora: pacientes,
            citas, pagos, presupuestos, recetas, notas de evolución y la configuración, más las fotografías y
            radiografías si lo eliges. Es un archivo ZIP con un archivo de Excel de tus pacientes y el detalle completo en
            archivos que se abren sin MO.
          </p>
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-edge/10 bg-field p-3 text-sm text-ink">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={incluyeArchivos}
            disabled={descargando}
            onChange={(e) => setIncluyeArchivos(e.target.checked)}
          />
          <span>
            <span className="font-semibold">Incluir fotografías y archivos</span>
            <span className="mt-0.5 block text-xs text-ink/50">
              {archivos === "calculando" && "Calculando cuánto pesan…"}
              {archivos === "error" && "No pudimos calcular cuánto pesan; la descarga funciona igual."}
              {typeof archivos === "object" &&
                (archivos.total === 0
                  ? "Todavía no hay fotografías ni archivos guardados."
                  : `${archivos.total} archivo${archivos.total === 1 ? "" : "s"}, ${formatoTamano(archivos.bytes)}.`)}
            </span>
          </span>
        </label>

        {pesaMucho && incluyeArchivos && (
          <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
            Tus archivos pesan más de 500 MB. El respaldo se arma en la memoria de este equipo y podría tardar mucho o
            fallar. Descárgalo desde una computadora, no desde el celular, o descarga primero solo los datos
            (desmarca la casilla).
          </p>
        )}

        {ultimo && (
          <p className={`text-xs ${viejo ? "text-warning" : "text-ink/50"}`}>
            Último respaldo descargado desde este equipo: {new Date(ultimo).toLocaleDateString("es-MX", { dateStyle: "long" })}
            {viejo ? ` (hace ${diasDesde(ultimo)} días). Conviene descargar uno nuevo.` : "."}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={descargar}
            disabled={descargando || !clinicUid}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {descargando ? "Descargando…" : "Descargar respaldo"}
          </button>
          {descargando && (
            <button
              onClick={() => {
                canceladoRef.current = true;
              }}
              className="rounded-lg border border-edge/20 px-4 py-2 text-sm text-ink/70 hover:bg-field"
            >
              Cancelar
            </button>
          )}
        </div>

        {progreso && (
          <div role="status" aria-live="polite" className="space-y-1.5">
            <p className="text-xs text-ink/70">{progreso.texto}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-field">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${Math.round((progreso.fraccion ?? 0.05) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </p>
        )}

        {resultado && (
          <p role="status" className="rounded-xl border border-success/40 bg-success/10 p-3 text-xs text-success">
            Listo: se descargó <strong>{resultado.nombre}</strong>.
            {resultado.omitidos > 0 &&
              ` ${resultado.omitidos} archivo${resultado.omitidos === 1 ? "" : "s"} no se pudo${resultado.omitidos === 1 ? "" : "ieron"} descargar; la lista quedó en LEEME.txt dentro del ZIP.`}
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm text-accent">
        <p>
          <strong>Cuídalo como un expediente:</strong> el archivo trae información médica y personal de tus pacientes. Guárdalo
          en un lugar seguro (una memoria USB o un disco externo que tengas bajo llave, no en un correo ni en un
          grupo de WhatsApp) y bórralo cuando ya no lo necesites.
        </p>
        <p className="mt-2">
          Cada descarga queda anotada en la bitácora de accesos (Administración → Colaboradores): quién la hizo y cuándo.
          Solo el administrador puede descargar el respaldo.
        </p>
        <p className="mt-2">
          No incluye datos personales de quien fundó la clínica (contactos de colegas, avisos de MO Conecta) ni la
          información de la suscripción.
        </p>
      </div>
    </div>
  );
}
