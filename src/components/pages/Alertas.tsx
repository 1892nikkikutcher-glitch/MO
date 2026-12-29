"use client";

import { useEffect, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { activarAvisos, apagarAvisos, estadoDeAvisos, type EstadoAvisos } from "@/lib/avisosCliente";

const TEXTOS: Record<EstadoAvisos, string> = {
  "sin-configurar": "Las alertas todavía no están configuradas en MO.",
  "no-soportado": "Este navegador no puede recibir alertas. En iPhone, primero agrega MO a la pantalla de inicio y ábrelo desde ahí.",
  bloqueado: "Las notificaciones de MO están bloqueadas. Permítelas en los ajustes del navegador o del teléfono y vuelve a entrar aquí.",
  apagado: "Este dispositivo no recibe alertas.",
  encendido: "✅ Este dispositivo recibe alertas.",
};

export default function Alertas() {
  const { clinicUid } = usePatientData();
  const [estado, setEstado] = useState<EstadoAvisos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setEstado(estadoDeAvisos()), []);

  const cambiar = async (accion: () => Promise<void>) => {
    setOcupado(true);
    setError("");
    try {
      await accion();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar.");
    } finally {
      setEstado(estadoDeAvisos());
      setOcupado(false);
    }
  };

  if (!estado) return null;
  return (
    <div className="max-w-xl space-y-4 rounded-2xl border border-edge/10 bg-surface p-6">
      <p className="text-sm font-semibold text-ink">{TEXTOS[estado]}</p>
      <ul className="list-disc space-y-1 pl-5 text-xs text-ink/60">
        <li>Cita nueva o cancelada: le llega al médico de la cita y a recepción.</li>
        <li>Paciente en espera: le llega al médico de la cita.</li>
        <li>En la pantalla solo aparecen la fecha, la hora y las iniciales del paciente.</li>
        <li>El dispositivo que hace el cambio no recibe su propio aviso. Sin conexión no llegan.</li>
        <li>En Xiaomi, permite las notificaciones de Chrome o MO y quítale las restricciones de batería.</li>
      </ul>
      {estado === "apagado" && (
        <button
          onClick={() => clinicUid && cambiar(() => activarAvisos(clinicUid))}
          disabled={ocupado || !clinicUid}
          className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent disabled:opacity-40"
        >
          {ocupado ? "Activando…" : "Recibir alertas en este dispositivo"}
        </button>
      )}
      {estado === "encendido" && (
        <button onClick={() => cambiar(apagarAvisos)} disabled={ocupado} className="rounded-lg border border-edge/15 px-4 py-2 text-sm font-semibold text-ink/80 disabled:opacity-40">
          Dejar de recibir
        </button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
