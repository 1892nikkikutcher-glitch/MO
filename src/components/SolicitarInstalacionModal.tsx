"use client";

import { useState } from "react";
import { auth } from "@/lib/firebase";
import {
  FORMAS_CONTACTO,
  HORARIOS,
  ORIGEN_DATOS,
  RANGOS_PACIENTES,
  armarMensajeInstalacion,
  problemaDeSolicitud,
  type FormaContacto,
  type OrigenDatos,
  type SolicitudInstalacion,
} from "@/lib/instalacionAsistida";

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink placeholder-ink/30 outline-none focus:border-accent/60";

/** Clave (por consultorio) para no seguir ofreciendo la instalación a quien ya la pidió. */
export function claveInstalacionSolicitada(clinicUid: string) {
  return `mo:instalacionSolicitada:${clinicUid}`;
}

export default function SolicitarInstalacionModal({
  clinicUid,
  nombreInicial,
  telefonoInicial,
  onClose,
}: {
  clinicUid: string;
  nombreInicial?: string;
  telefonoInicial?: string;
  onClose: () => void;
}) {
  const [datos, setDatos] = useState<SolicitudInstalacion>({
    nombre: nombreInicial ?? "",
    whatsapp: telefonoInicial ?? "",
    origen: "excel",
    pacientes: RANGOS_PACIENTES[1],
    forma: "whatsapp",
    horario: HORARIOS[3],
    nota: "",
  });
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");

  const cambiar = <K extends keyof SolicitudInstalacion>(campo: K, valor: SolicitudInstalacion[K]) =>
    setDatos((d) => ({ ...d, [campo]: valor }));

  const enviar = async () => {
    const problema = problemaDeSolicitud(datos);
    if (problema) {
      setError(problema);
      return;
    }
    setEnviando(true);
    setError("");
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/sugerencias", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify({ categoria: "instalacion", mensaje: armarMensajeInstalacion(datos) }),
      });
      const respuesta = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(respuesta.error || "No se pudo enviar tu solicitud.");
      try {
        localStorage.setItem(claveInstalacionSolicitada(clinicUid), new Date().toISOString());
      } catch {
        // sin almacenamiento: la oferta puede volver a aparecer, no pasa nada
      }
      setEnviado(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar tu solicitud.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Instalación asistida"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {enviado ? (
          <div className="space-y-4 text-center">
            <p className="text-2xl">✅</p>
            <h3 className="text-base font-semibold text-ink">¡Recibimos tu solicitud!</h3>
            <p className="text-sm text-ink/60">
              Te contactaremos {datos.forma === "whatsapp" ? "por WhatsApp" : "para agendar la videollamada"} para dejar MO listo contigo. Si ya tienes tu lista de pacientes en Excel,
              ten el archivo a la mano.
            </p>
            <button
              onClick={onClose}
              className="w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <>
            <div className="mb-1 flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-ink">Te dejamos MO listo en 15 minutos</h3>
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink/50 hover:bg-surface hover:text-ink"
              >
                ✕
              </button>
            </div>
            <p className="mb-4 text-xs text-ink/50">
              Nosotros importamos tus pacientes, revisamos tu agenda y tus tratamientos, y te enseñamos a usar lo básico. Sin costo. Cuéntanos cómo trabajas hoy y te contactamos.
            </p>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">Tu nombre</label>
                <input type="text" value={datos.nombre} onChange={(e) => cambiar("nombre", e.target.value)} placeholder="Ej. Dra. Ana Mendoza" className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">Tu WhatsApp (10 dígitos)</label>
                <input type="tel" inputMode="tel" value={datos.whatsapp} onChange={(e) => cambiar("whatsapp", e.target.value)} placeholder="55 1234 5678" className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">¿Dónde llevas hoy a tus pacientes?</label>
                <select value={datos.origen} onChange={(e) => cambiar("origen", e.target.value as OrigenDatos)} className={inputClass}>
                  {ORIGEN_DATOS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.etiqueta}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">¿Cuántos pacientes, más o menos?</label>
                <select value={datos.pacientes} onChange={(e) => cambiar("pacientes", e.target.value as SolicitudInstalacion["pacientes"])} className={inputClass}>
                  {RANGOS_PACIENTES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink/60">¿Cómo prefieres?</label>
                  <select value={datos.forma} onChange={(e) => cambiar("forma", e.target.value as FormaContacto)} className={inputClass}>
                    {FORMAS_CONTACTO.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink/60">¿A qué hora?</label>
                  <select value={datos.horario} onChange={(e) => cambiar("horario", e.target.value as SolicitudInstalacion["horario"])} className={inputClass}>
                    {HORARIOS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink/60">¿Algo más que debamos saber? (opcional)</label>
                <textarea
                  value={datos.nota}
                  onChange={(e) => cambiar("nota", e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Ej. Tengo dos consultorios y una asistente."
                  className={inputClass}
                />
              </div>
            </div>

            {error && <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}

            <div className="mt-5 flex justify-end gap-3">
              <button onClick={onClose} className="rounded-lg border border-edge/15 px-4 py-2 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface">
                Ahora no
              </button>
              <button
                onClick={enviar}
                disabled={enviando}
                className="rounded-lg border border-accent/60 bg-accent/15 px-5 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-50"
              >
                {enviando ? "Enviando…" : "Quiero que me ayuden"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
