"use client";

/** La «campana» de MO: avisos generales de las interconsultas (solicitudes de acceso). Como una notificación de
 * Facebook: llega el aviso, lo abres y la acción pendiente queda a la vista. Los avisos nunca muestran nombres de
 * pacientes, diagnósticos ni datos clínicos. */

import { useEffect, useState } from "react";
import { useMoConecta } from "@/context/MoConectaContext";
import { detalleSolicitudAccesoApi, resolverSolicitudAccesoApi, type DetalleSolicitudAccesoApi } from "@/lib/conectaApi";
import {
  ACCION_NOTIFICACION,
  TEXTO_NOTIFICACION,
  requiereDecision,
  type NotificacionConecta,
} from "@/lib/notificacionesConecta";

const botonPrimario =
  "rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const botonSecundario =
  "rounded-lg border border-edge/10 bg-surface px-4 py-2 text-sm text-ink/70 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";

export function CampanaIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0" aria-hidden="true">
      <path
        d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M10 20a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Botón del encabezado, con el indicador de avisos sin leer. */
export function BotonCampana({ onClick }: { onClick: () => void }) {
  const { notificacionesSinLeer } = useMoConecta();
  return (
    <button
      onClick={onClick}
      title="Avisos"
      aria-label={notificacionesSinLeer > 0 ? `Avisos, ${notificacionesSinLeer} sin leer` : "Avisos"}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-surface hover:text-ink"
    >
      <CampanaIcon />
      {notificacionesSinLeer > 0 && (
        <span
          data-testid="avisos-sin-leer"
          className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white"
        >
          {notificacionesSinLeer > 9 ? "9+" : notificacionesSinLeer}
        </span>
      )}
    </button>
  );
}

function fechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const ETIQUETA_ESTADO: Record<string, string> = { aprobada: "Aprobada", rechazada: "Rechazada", vencida: "Vencida" };

/** Panel con la lista de avisos. `alAbrirInterconsulta` lleva a la sala del caso (la de siempre). */
export function PanelAvisos({ onClose, alAbrirInterconsulta }: { onClose: () => void; alAbrirInterconsulta: (id: string) => void }) {
  const { notificaciones, marcarNotificacionLeida } = useMoConecta();
  const [revisando, setRevisando] = useState<NotificacionConecta | null>(null);
  // Estado actual de cada solicitud que me tocaba decidir, para decir «Requiere tu aprobación» solo mientras siga así.
  const [estados, setEstados] = useState<Record<string, DetalleSolicitudAccesoApi["estado"]>>({});

  const porDecidir = notificaciones.filter((n) => n.tipo === "acceso_solicitado");
  useEffect(() => {
    let vivo = true;
    for (const n of porDecidir) {
      if (estados[n.solicitudId]) continue;
      detalleSolicitudAccesoApi(n.interconsultaId, n.solicitudId)
        .then((d) => vivo && setEstados((prev) => ({ ...prev, [n.solicitudId]: d.estado })))
        .catch(() => undefined);
    }
    return () => {
      vivo = false;
    };
    // Se vuelve a correr al faltar el estado de alguna (p. ej. al regresar de revisar una solicitud).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [porDecidir.map((n) => `${n.solicitudId}:${estados[n.solicitudId] ?? ""}`).join("|")]);

  function accion(n: NotificacionConecta) {
    if (n.tipo === "acceso_solicitado") {
      void marcarNotificacionLeida(n.id);
      setRevisando(n);
    } else if (n.tipo === "acceso_aprobado") {
      void marcarNotificacionLeida(n.id);
      onClose();
      alAbrirInterconsulta(n.interconsultaId);
    } else {
      void marcarNotificacionLeida(n.id);
    }
  }

  if (revisando) {
    return (
      <RevisarSolicitud
        notificacion={revisando}
        onClose={() => {
          setRevisando(null);
          // Se vuelve a leer su estado al regresar a la lista.
          setEstados((prev) => {
            const siguiente = { ...prev };
            delete siguiente[revisando.solicitudId];
            return siguiente;
          });
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Avisos"
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Avisos</h3>
          <button onClick={onClose} aria-label="Cerrar avisos" className="text-ink/50 hover:text-ink">
            ✕
          </button>
        </div>

        {notificaciones.length === 0 ? (
          <p className="mt-4 text-sm text-ink/50">No tienes avisos por ahora.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {notificaciones.map((n) => {
              const estado = estados[n.solicitudId];
              const pendiente = requiereDecision(n.tipo, estado);
              return (
                <li
                  key={n.id}
                  data-testid="aviso"
                  className={`rounded-xl border p-3 ${n.leida ? "border-edge/10 bg-surface" : "border-accent/40 bg-accent/10"}`}
                >
                  <div className="flex items-start gap-2">
                    {!n.leida && <span aria-label="Sin leer" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{TEXTO_NOTIFICACION[n.tipo]}</p>
                      {pendiente && <p className="mt-0.5 text-xs font-medium text-warning">Requiere tu aprobación</p>}
                      {n.tipo === "acceso_solicitado" && estado && !pendiente && (
                        <p className="mt-0.5 text-xs text-ink/50">{ETIQUETA_ESTADO[estado] ?? estado}</p>
                      )}
                      <p className="mt-0.5 text-[11px] text-ink/40">{fechaCorta(n.creadoEl)}</p>
                    </div>
                  </div>
                  {(n.tipo !== "acceso_solicitado" || pendiente || !estado) && (
                    <div className="mt-2 flex justify-end">
                      <button onClick={() => accion(n)} className={n.tipo === "acceso_rechazado" ? botonSecundario : botonPrimario}>
                        {ACCION_NOTIFICACION[n.tipo]}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** «Revisar solicitud»: quién pidió acceso (nombre y correo verificado) y los botones para decidir. */
function RevisarSolicitud({ notificacion, onClose }: { notificacion: NotificacionConecta; onClose: () => void }) {
  const [detalle, setDetalle] = useState<DetalleSolicitudAccesoApi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<"aprobada" | "rechazada" | null>(null);

  useEffect(() => {
    let vivo = true;
    detalleSolicitudAccesoApi(notificacion.interconsultaId, notificacion.solicitudId)
      .then((d) => vivo && setDetalle(d))
      .catch((e) => vivo && setError(e instanceof Error ? e.message : "No se pudo abrir la solicitud."));
    return () => {
      vivo = false;
    };
  }, [notificacion.interconsultaId, notificacion.solicitudId]);

  async function decidir(accion: "aprobar" | "rechazar") {
    setEnviando(true);
    setError(null);
    try {
      await resolverSolicitudAccesoApi(notificacion.interconsultaId, notificacion.solicitudId, accion);
      setResultado(accion === "aprobar" ? "aprobada" : "rechazada");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar tu decisión.");
    } finally {
      setEnviando(false);
    }
  }

  const estadoFinal = resultado ?? (detalle && detalle.estado !== "pendiente" ? detalle.estado : null);

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Revisar solicitud"
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Solicitud de acceso a una interconsulta</h3>
          <button onClick={onClose} aria-label="Cerrar" className="text-ink/50 hover:text-ink">
            ✕
          </button>
        </div>

        {!detalle && !error && <p className="mt-4 text-sm text-ink/50">Abriendo la solicitud…</p>}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}

        {detalle && (
          <div className="mt-3 space-y-3">
            {!estadoFinal && <p className="text-sm font-medium text-warning">Requiere tu aprobación</p>}
            <div className="rounded-xl border border-edge/10 bg-surface p-3 text-sm">
              <p className="text-xs text-ink/50">Pide acceso</p>
              <p className="font-medium text-ink">{detalle.solicitanteNombre ?? "Colega sin perfil profesional en MO"}</p>
              <p className="mt-2 text-xs text-ink/50">Correo verificado</p>
              <p className="break-all text-ink">{detalle.solicitanteCorreo || "—"}</p>
            </div>
            {!estadoFinal && (
              <p className="text-xs text-ink/50">
                Al aprobar, esta persona podrá abrir solo esta interconsulta, con los permisos de siempre. Por privacidad,
                este aviso no muestra datos del paciente.
              </p>
            )}

            {estadoFinal === "aprobada" && <p className="text-sm font-medium text-success">Acceso aprobado</p>}
            {estadoFinal === "rechazada" && <p className="text-sm font-medium text-ink/70">Solicitud rechazada</p>}
            {estadoFinal === "vencida" && <p className="text-sm text-ink/60">Esta solicitud venció.</p>}

            <div className="flex flex-wrap justify-end gap-2">
              {!estadoFinal && detalle.puedeDecidir ? (
                <>
                  <button onClick={() => decidir("rechazar")} disabled={enviando} className={botonSecundario}>
                    Rechazar
                  </button>
                  <button onClick={() => decidir("aprobar")} disabled={enviando} className={botonPrimario}>
                    {enviando ? "Guardando…" : "Aprobar acceso"}
                  </button>
                </>
              ) : (
                <button onClick={onClose} className={botonSecundario}>
                  Cerrar
                </button>
              )}
            </div>
            {!estadoFinal && !detalle.puedeDecidir && (
              <p className="text-xs text-ink/50">Esta solicitud la decide quien envió el caso.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
