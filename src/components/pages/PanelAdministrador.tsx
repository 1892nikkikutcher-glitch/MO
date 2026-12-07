"use client";

import { useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import { usePrivacidad } from "@/context/PrivacidadContext";
import CandadoPrivacidad from "@/components/CandadoPrivacidad";
import { planesDisponibles, type PlanId, type CategoriaSugerencia, type EstadoSugerencia } from "@/lib/patientData";
import { adminOtorgarFundadoraApi, adminVerificarPerfilApi, verEvidenciaVerificacionApi } from "@/lib/conectaApi";
import type { EstadoVerificacion } from "@/lib/moConecta";
import { errorDeCambioAdmin, normalizarCorreo } from "@/lib/cambioCorreo";

type ClinicaResumen = {
  id: string;
  nombre: string;
  correoContacto: string;
  creadoEl: string | null;
  estadoCuenta: "activa" | "suspendida" | "cancelada";
  usuarios: number;
  planActivo: PlanId;
  estadoSuscripcion: "prueba" | "activa" | "atrasada" | "cancelada";
  origenSuscripcion: "stripe" | "manual";
  mrr: number;
  ultimaActividad: string | null;
  diasRestantesPrueba: number | null;
  pruebaVencida: boolean;
  /** Acceso de cortesía: sin pagar y sin periodo de prueba. */
  cortesia: boolean;
  cortesiaDesde: string | null;
  cortesiaNota: string;
  /** Campaña "Año gratis": vigente hoy, hasta cuándo, si es fundador y cuántos colegas invitados ya se activaron. */
  anioGratis: boolean;
  anioGratisHasta: string | null;
  fundador: boolean;
  referidosActivados: number;
  /** WhatsApp que dio al registrarse (10 dígitos; vacío si no lo dio), tipo de cuenta declarado y aviso de la promoción. */
  whatsapp: string;
  tipoCuenta: "consultorio" | "clinica" | null;
  /** Todavía puede reclamar el año gratis: tiene sentido avisarle. */
  puedeAvisarAnioGratis: boolean;
  /** Cuándo se le mandó el correo de la promoción (ISO), o null si aún no. */
  avisoAnioGratisEl: string | null;
};

type SugerenciaResumen = {
  id: string;
  clinicNombre: string;
  autor: string;
  categoria: CategoriaSugerencia;
  mensaje: string;
  estado: EstadoSugerencia;
  fecha: string;
};

type PerfilPendienteResumen = {
  uid: string;
  nombreCompleto: string;
  estadoVerificacion: EstadoVerificacion;
  correo: string | null;
  cedulaProfesional: string | null;
  cedulaEspecialidad: string | null;
  especialidadCedula: string | null;
  tieneEvidencia: boolean;
};

type MoConectaResumen = {
  perfilesTotal: number;
  perfilesVerificados: number;
  perfilesPendientes: PerfilPendienteResumen[];
  interconsultasTotal: number;
  interconsultasPorEstado: Record<string, number>;
  invitacionesTotal: number;
  invitacionesReclamadas: number;
  afiliacionesActivas: number;
  eventosUltimos30Dias: Record<string, number>;
};

type Resumen = {
  consultoriosRegistrados: number;
  usuariosTotales: number;
  suscripcionesPagando: number;
  mrr: number;
  arpu: number;
  porPlan: Record<string, number>;
  conversion: number;
  nuevasDelMes: number;
  pruebasActivas: number;
  pruebasVencidas: number;
  cortesias: number;
  aniosGratisVigentes: number;
  referidosActivados: number;
  cupoFundadores: { activa: boolean; cupo: number; tomados: number; restantes: number };
  cancelaciones: number;
  churnMensual: number | null;
  clinicas: ClinicaResumen[];
  sugerencias: SugerenciaResumen[];
  moConecta: MoConectaResumen;
};

const inputClass =
  "w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60";

const categoriaLabel: Record<CategoriaSugerencia, string> = {
  sugerencia: "Sugerencia",
  problema: "Problema",
  nueva_funcion: "Nueva función",
  facturacion: "Facturación",
  instalacion: "Instalación asistida",
  otro: "Otro",
};

const estadoCuentaLabel: Record<ClinicaResumen["estadoCuenta"], { texto: string; clase: string }> = {
  activa: { texto: "Activa", clase: "bg-success/10 text-success" },
  suspendida: { texto: "Suspendida", clase: "bg-warning/10 text-warning" },
  cancelada: { texto: "Cancelada", clase: "bg-danger/10 text-danger" },
};

const estadoSuscripcionLabel: Record<ClinicaResumen["estadoSuscripcion"], { texto: string; clase: string }> = {
  prueba: { texto: "Prueba", clase: "bg-ink/10 text-ink/60" },
  activa: { texto: "Activa", clase: "bg-success/10 text-success" },
  atrasada: { texto: "Atrasada", clase: "bg-warning/10 text-warning" },
  cancelada: { texto: "Cancelada", clase: "bg-danger/10 text-danger" },
};

function formatMoneda(n: number) {
  return `$${n.toLocaleString("es-MX", { maximumFractionDigits: 0 })} MXN`;
}

function formatFecha(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return "—";
  }
}

async function llamarApi(path: string, options: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      Authorization: `Bearer ${token ?? ""}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Ocurrió un error.");
  return data;
}

/** Aviso del año gratis a los consultorios que ya existían: primero se ve a quién y con qué texto; el envío real
 * solo ocurre al confirmar. Cada consultorio recibe el aviso una sola vez. */
function AvisoAnioGratisExistentes() {
  const [vista, setVista] = useState<{
    configurado: boolean;
    campanaActiva: boolean;
    destinatarios: { nombre: string; correo: string }[];
    ejemplo: { asunto: string; texto: string };
  } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState("");
  const [error, setError] = useState("");

  const revisar = async () => {
    setCargando(true);
    setError("");
    setResultado("");
    try {
      setVista(await llamarApi("/api/admin/aviso-anio-gratis"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la vista previa.");
    } finally {
      setCargando(false);
    }
  };

  const enviar = async () => {
    if (!vista) return;
    if (!window.confirm(`Se enviará un correo a ${vista.destinatarios.length} consultorio(s). Cada uno lo recibe una sola vez. ¿Enviar ahora?`)) return;
    setEnviando(true);
    setError("");
    try {
      const r = await llamarApi("/api/admin/aviso-anio-gratis", { method: "POST", body: JSON.stringify({ confirmar: true }) });
      setResultado(`Enviados: ${r.enviados}${r.fallidos > 0 ? ` · No se pudieron enviar: ${r.fallidos} (puedes volver a intentarlo; los ya enviados no se repiten)` : ""}`);
      setVista(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo enviar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Avisar del año gratis a los consultorios que ya existían</p>
          <p className="text-xs text-ink/50">Les llega un correo una sola vez, con su liga para entrar. Primero ves a quién y con qué texto.</p>
        </div>
        <button
          onClick={revisar}
          disabled={cargando || enviando}
          className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-50"
        >
          {cargando ? "Revisando…" : "Ver a quién se enviaría"}
        </button>
      </div>

      {error && <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
      {resultado && <p className="mt-3 rounded-lg bg-success/10 px-3 py-2 text-xs text-success">{resultado}</p>}

      {vista && (
        <div className="mt-4 space-y-3 text-sm">
          {!vista.configurado && (
            <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              El correo no está configurado en Vercel (faltan SMTP_HOST, SMTP_USER y SMTP_PASS), así que todavía no se puede enviar.
            </p>
          )}
          {!vista.campanaActiva && <p className="text-xs text-warning">La campaña Año gratis está cerrada: no se puede enviar este aviso.</p>}
          <div>
            <p className="font-medium text-ink">
              {vista.destinatarios.length === 0 ? "No hay consultorios pendientes de aviso." : `Se enviaría a ${vista.destinatarios.length} consultorio(s):`}
            </p>
            {vista.destinatarios.length > 0 && (
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs text-ink/70">
                {vista.destinatarios.map((d) => (
                  <li key={d.correo}>
                    {d.nombre || "(sin nombre)"} — {d.correo}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="font-medium text-ink">Asunto: {vista.ejemplo.asunto}</p>
            <pre className="mt-1 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-field p-3 font-sans text-xs text-ink/70">{vista.ejemplo.texto}</pre>
          </div>
          <button
            onClick={enviar}
            disabled={enviando || !vista.configurado || !vista.campanaActiva || vista.destinatarios.length === 0}
            className="rounded-lg border border-accent/60 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-40"
          >
            {enviando ? "Enviando…" : `Enviar a ${vista.destinatarios.length} consultorio(s)`}
          </button>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  sensible,
  oculto,
}: {
  label: string;
  value: string;
  sub?: string;
  /** true si el valor es una cifra financiera que debe ocultarse tras el candado de privacidad. */
  sensible?: boolean;
  oculto?: boolean;
}) {
  const ocultarEsteValor = sensible && oculto;
  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-4">
      <p className={`text-2xl font-semibold text-ink ${ocultarEsteValor ? "blur-[6px] select-none" : ""}`}>
        {ocultarEsteValor ? "••••••" : value}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-ink/50">{label}</p>
      {sub && <p className="mt-1 text-xs text-ink/40">{sub}</p>}
    </div>
  );
}

function EditarPlanModal({ clinica, onClose, onGuardado }: { clinica: ClinicaResumen; onClose: () => void; onGuardado: () => void }) {
  const [planActivo, setPlanActivo] = useState<PlanId>(clinica.planActivo);
  const [estadoSuscripcion, setEstadoSuscripcion] = useState(clinica.estadoSuscripcion);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const guardar = async () => {
    setGuardando(true);
    setError("");
    try {
      await llamarApi(`/api/admin/clinicas/${clinica.id}`, {
        method: "PATCH",
        body: JSON.stringify({ accion: "editar-plan", planActivo, estadoSuscripcion }),
      });
      onGuardado();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-edge/10 bg-modal p-6">
        <h3 className="text-base font-semibold text-ink">Editar plan — {clinica.nombre}</h3>

        {clinica.origenSuscripcion === "stripe" && (
          <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
            Esta clínica tiene una suscripción real de Stripe. Cambiarla aquí no cancela ni modifica el cobro en
            Stripe — solo cambia lo que ve MO, y quedará marcada como manual hasta el próximo evento de Stripe.
          </p>
        )}

        <label className="mb-1 mt-4 block text-xs font-medium text-ink/60">Plan</label>
        <select value={planActivo} onChange={(e) => setPlanActivo(e.target.value as PlanId)} className={inputClass}>
          {planesDisponibles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>

        <label className="mb-1 mt-4 block text-xs font-medium text-ink/60">Estado de la suscripción</label>
        <select
          value={estadoSuscripcion}
          onChange={(e) => setEstadoSuscripcion(e.target.value as ClinicaResumen["estadoSuscripcion"])}
          className={inputClass}
        >
          {(["prueba", "activa", "atrasada", "cancelada"] as const).map((s) => (
            <option key={s} value={s}>
              {estadoSuscripcionLabel[s].texto}
            </option>
          ))}
        </select>

        {error && <p className="mt-3 text-xs text-danger">{error}</p>}

        <div className="mt-6 flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface">
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex-1 rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-colors hover:bg-accent/25 disabled:opacity-40"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EliminarClinicaModal({ clinica, onClose, onEliminado }: { clinica: ClinicaResumen; onClose: () => void; onEliminado: () => void }) {
  const [texto, setTexto] = useState("");
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState("");
  // Si la clínica no tiene nombre propio, pedir que se escriba el
  // placeholder "(sin nombre)" tal cual (con paréntesis) sería una mala
  // confirmación — se pide una palabra fija en su lugar. Comparación sin
  // distinguir mayúsculas para no exigir precisión innecesaria.
  const tieneNombrePropio = Boolean(clinica.nombre) && clinica.nombre !== "(sin nombre)";
  const palabraConfirmacion = tieneNombrePropio ? clinica.nombre : "ELIMINAR";
  const habilitado = texto.trim().toLowerCase() === palabraConfirmacion.toLowerCase();

  const eliminar = async () => {
    setEliminando(true);
    setError("");
    try {
      await llamarApi(`/api/admin/clinicas/${clinica.id}`, { method: "DELETE" });
      onEliminado();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar.");
      setEliminando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-danger/40 bg-modal p-6">
        <h3 className="text-base font-semibold text-ink">Eliminar registro de {clinica.nombre}</h3>
        <p className="mt-2 text-sm text-ink/70">
          Esto borra únicamente el registro de esta clínica en la plataforma (deja de aparecer aquí y pierde
          acceso). <span className="font-semibold text-ink">No borra su información clínica</span> — pacientes,
          citas, presupuestos e historia clínica siguen intactos.
        </p>
        <p className="mt-2 text-sm text-ink/70">
          Para revocar acceso sin perder nada, usa <span className="font-semibold">Suspender</span> en vez de esto.
        </p>
        <p className="mt-4 text-xs text-ink/50">
          Escribe <span className="font-semibold text-ink">{palabraConfirmacion}</span> para confirmar:
        </p>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} className={`${inputClass} mt-1`} />
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface">
            Cancelar
          </button>
          <button
            onClick={eliminar}
            disabled={!habilitado || eliminando}
            className="flex-1 rounded-lg bg-danger py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {eliminando ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Soporte: cambia el correo de una cuenta cuando su dueño ya no puede hacerlo.
 * Ver /api/admin/cuentas/[uid]/correo para las garantías del lado servidor. */
function CambiarCorreoCuentaModal({
  miembro,
  onClose,
  onListo,
}: {
  miembro: { uid: string; nombre?: string; correo: string };
  onClose: () => void;
  onListo: () => void;
}) {
  const [correoNuevo, setCorreoNuevo] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [verificacion, setVerificacion] = useState("");
  const [invalidarContrasena, setInvalidarContrasena] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<{ correoEnviado: boolean } | null>(null);

  const falla = errorDeCambioAdmin({
    correoActual: miembro.correo,
    correoNuevo,
    confirmacionCorreoActual: confirmacion,
    verificacion,
  });

  async function aplicar() {
    if (falla) {
      setError(falla);
      return;
    }
    setEnviando(true);
    setError("");
    try {
      const data = await llamarApi(`/api/admin/cuentas/${miembro.uid}/correo`, {
        method: "POST",
        body: JSON.stringify({
          correoNuevo,
          confirmacionCorreoActual: confirmacion,
          verificacion,
          invalidarContrasena,
        }),
      });
      setResultado({ correoEnviado: data.correoEnviado === true });
      onListo();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar el correo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Cambiar correo de una cuenta</h3>
          <button onClick={onClose} className="text-ink/40 hover:text-ink">
            ✕
          </button>
        </div>

        {resultado ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="rounded-lg border border-success/30 bg-success/10 p-3 text-success">
              Listo. El correo de {miembro.nombre || "la cuenta"} ahora es{" "}
              <span className="font-semibold">{normalizarCorreo(correoNuevo)}</span>. Se cerraron sus sesiones
              abiertas
              {invalidarContrasena ? " y su contraseña anterior ya no sirve" : ""}.
            </p>
            {resultado.correoEnviado ? (
              <p className="text-ink/70">
                Le enviamos un enlace a ese correo para que elija su contraseña nueva. Si no lo ve, que revise
                Spam; también puede usar «¿Olvidé mi contraseña?» en la pantalla de entrada.
              </p>
            ) : (
              <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-warning">
                El cambio se hizo, pero no pudimos mandar el enlace. Pídele que use «¿Olvidé mi contraseña?» en la
                pantalla de entrada con su correo nuevo.
              </p>
            )}
            <button
              onClick={onClose}
              className="rounded-lg border border-accent/60 bg-accent/15 px-5 py-2 text-sm font-semibold text-accent"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              Quien cambia el correo de una cuenta puede quedarse con el expediente del consultorio. Haz esto solo
              después de comprobar que quien lo pide es el dueño de la cuenta. Queda en la bitácora.
            </p>
            <p className="text-ink/60">
              Cuenta: <span className="font-semibold text-ink">{miembro.nombre || "(sin nombre)"}</span> ·{" "}
              {miembro.correo}
            </p>

            <label className="block">
              <span className="text-ink/60">Correo nuevo</span>
              <input
                type="email"
                value={correoNuevo}
                onChange={(e) => setCorreoNuevo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-edge/15 bg-inset px-3 py-2 text-ink focus:border-accent/60 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-ink/60">Para confirmar, escribe el correo ACTUAL de la cuenta</span>
              <input
                type="email"
                value={confirmacion}
                onChange={(e) => setConfirmacion(e.target.value)}
                placeholder={miembro.correo}
                className="mt-1 w-full rounded-lg border border-edge/15 bg-inset px-3 py-2 text-ink placeholder:text-ink/25 focus:border-accent/60 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-ink/60">¿Cómo verificaste su identidad?</span>
              <textarea
                value={verificacion}
                onChange={(e) => setVerificacion(e.target.value)}
                rows={3}
                placeholder="Ej. Videollamada: mostró su cédula profesional y confirmó el teléfono del consultorio."
                className="mt-1 w-full rounded-lg border border-edge/15 bg-inset px-3 py-2 text-ink placeholder:text-ink/25 focus:border-accent/60 focus:outline-none"
              />
            </label>
            <label className="flex items-start gap-2 text-ink/70">
              <input
                type="checkbox"
                checked={invalidarContrasena}
                onChange={(e) => setInvalidarContrasena(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Invalidar la contraseña anterior (recomendado). La persona elige una nueva con el enlace que le
                llega al correo nuevo.
              </span>
            </label>

            {error && <p className="text-danger">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={onClose} className="rounded-lg px-4 py-2 text-ink/60 hover:text-ink">
                Cancelar
              </button>
              <button
                onClick={aplicar}
                disabled={enviando || Boolean(falla)}
                className="rounded-lg border border-accent/60 bg-accent/15 px-5 py-2 font-semibold text-accent disabled:opacity-40"
              >
                {enviando ? "Cambiando…" : "Cambiar correo"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DetalleClinicaModal({ clinicId, onClose }: { clinicId: string; onClose: () => void }) {
  const [detalle, setDetalle] = useState<any>(null);
  const [error, setError] = useState("");
  const [cuentaACambiar, setCuentaACambiar] = useState<{ uid: string; nombre?: string; correo: string } | null>(null);

  const cargar = () =>
    llamarApi(`/api/admin/clinicas/${clinicId}`)
      .then(setDetalle)
      .catch((err) => setError(err instanceof Error ? err.message : "No se pudo cargar."));

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-edge/10 bg-modal p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Detalle de clínica</h3>
          <button onClick={onClose} className="text-ink/40 hover:text-ink">
            ✕
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        {!detalle && !error && <p className="mt-4 text-sm text-ink/50">Cargando…</p>}

        {detalle && (
          <div className="mt-4 space-y-4 text-sm">
            <div>
              <p className="text-lg font-semibold text-ink">{detalle.nombre || "(sin nombre)"}</p>
              <p className="text-ink/50">{detalle.correoContacto || "Sin correo de contacto"}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-edge/10 bg-inset p-4">
              <div>
                <p className="text-ink/40">Plan</p>
                <p className="font-medium text-ink">
                  {planesDisponibles.find((p) => p.id === detalle.suscripcion.planActivo)?.nombre}
                </p>
              </div>
              <div>
                <p className="text-ink/40">Estado de suscripción</p>
                <p className="font-medium text-ink">{estadoSuscripcionLabel[detalle.suscripcion.estadoSuscripcion as ClinicaResumen["estadoSuscripcion"]].texto}</p>
              </div>
              <div>
                <p className="text-ink/40">Origen</p>
                <p className="font-medium text-ink">{detalle.suscripcion.origenSuscripcion === "stripe" ? "Stripe" : "Manual"}</p>
              </div>
              <div>
                <p className="text-ink/40">Estado de cuenta</p>
                <p className="font-medium text-ink">{estadoCuentaLabel[(detalle.estadoCuenta ?? "activa") as ClinicaResumen["estadoCuenta"]].texto}</p>
              </div>
              <div>
                <p className="text-ink/40">Fecha de alta</p>
                <p className="font-medium text-ink">{formatFecha(detalle.creadoEl)}</p>
              </div>
              <div>
                <p className="text-ink/40">Último acceso</p>
                <p className="font-medium text-ink">{formatFecha(detalle.ultimoAcceso)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-edge/10 bg-inset p-4 sm:grid-cols-4">
              <div>
                <p className="text-lg font-semibold text-ink">{detalle.uso.pacientes}</p>
                <p className="text-xs text-ink/40">Pacientes</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-ink">{detalle.uso.citasTotales}</p>
                <p className="text-xs text-ink/40">Citas totales</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-ink">{detalle.uso.citasEsteMes}</p>
                <p className="text-xs text-ink/40">Citas este mes</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-ink">{detalle.uso.recursos}</p>
                <p className="text-xs text-ink/40">Médicos/unidades</p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/50">Usuarios ({detalle.miembros.length})</p>
              <div className="space-y-1.5">
                {detalle.miembros.map((m: any) => (
                  <div key={m.uid} className="flex items-center justify-between gap-2 rounded-lg border border-edge/10 px-3 py-1.5 text-xs">
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{m.nombre || m.correo}</span>
                      {m.nombre && <span className="block truncate text-ink/40">{m.correo}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-ink/40">{m.role === "admin" ? "Admin" : "Colaborador"}</span>
                      <button
                        onClick={() => setCuentaACambiar({ uid: m.uid, nombre: m.nombre, correo: m.correo })}
                        className="rounded-md border border-edge/15 px-2 py-0.5 text-ink/60 hover:text-ink"
                      >
                        Cambiar correo
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {detalle.sugerencias.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/50">
                  Sugerencias de esta clínica ({detalle.sugerencias.length})
                </p>
                <div className="space-y-1.5">
                  {detalle.sugerencias.map((s: SugerenciaResumen) => (
                    <div key={s.id} className="rounded-lg border border-edge/10 px-3 py-2 text-xs">
                      <p className="text-ink/40">
                        {categoriaLabel[s.categoria]} · {formatFecha(s.fecha)}
                      </p>
                      <p className="mt-0.5 text-ink">{s.mensaje}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {cuentaACambiar && (
        <CambiarCorreoCuentaModal
          miembro={cuentaACambiar}
          onClose={() => setCuentaACambiar(null)}
          onListo={cargar}
        />
      )}
    </div>
  );
}

const estadoVerificacionLabel: Record<EstadoVerificacion, { texto: string; clase: string }> = {
  pendiente: { texto: "Pendiente", clase: "bg-warning/10 text-warning" },
  verificado: { texto: "Verificado", clase: "bg-success/10 text-success" },
  rechazado: { texto: "Rechazado", clase: "bg-danger/10 text-danger" },
};

function PerfilPendienteRow({ perfil, onCambio }: { perfil: PerfilPendienteResumen; onCambio: () => void }) {
  const [accionando, setAccionando] = useState(false);
  const [error, setError] = useState("");

  async function resolver(accion: "verificar" | "rechazar") {
    setAccionando(true);
    setError("");
    try {
      await adminVerificarPerfilApi(perfil.uid, { accion });
      onCambio();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar.");
    } finally {
      setAccionando(false);
    }
  }

  async function verEvidencia() {
    setError("");
    try {
      await verEvidenciaVerificacionApi(perfil.uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir la evidencia.");
    }
  }

  return (
    <div className="rounded-xl border border-edge/10 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-ink">{perfil.nombreCompleto || "(sin nombre)"}</p>
          <p className="text-xs text-ink/50">
            {perfil.correo || "sin correo"} {perfil.cedulaProfesional && `· Cédula ${perfil.cedulaProfesional}`}
            {perfil.cedulaEspecialidad &&
              ` · Cédula especialidad ${perfil.cedulaEspecialidad}${perfil.especialidadCedula ? ` (${perfil.especialidadCedula})` : ""}`}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estadoVerificacionLabel[perfil.estadoVerificacion].clase}`}>
          {estadoVerificacionLabel[perfil.estadoVerificacion].texto}
        </span>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          onClick={verEvidencia}
          disabled={!perfil.tieneEvidencia}
          className="text-xs font-semibold text-ink/50 hover:text-ink disabled:opacity-30"
          title={perfil.tieneEvidencia ? "Ver evidencia de cédula" : "Todavía no sube evidencia"}
        >
          Ver evidencia
        </button>
        <button
          onClick={() => resolver("verificar")}
          disabled={accionando}
          className="text-xs font-semibold text-success hover:text-success disabled:opacity-40"
        >
          Verificar
        </button>
        <button
          onClick={() => resolver("rechazar")}
          disabled={accionando}
          className="text-xs font-semibold text-danger hover:text-danger disabled:opacity-40"
        >
          Rechazar
        </button>
      </div>
    </div>
  );
}

function MoConectaSeccion({ resumen, onCambio }: { resumen: MoConectaResumen; onCambio: () => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard label="Perfiles MO Conecta" value={String(resumen.perfilesTotal)} />
        <MetricCard label="Perfiles verificados" value={String(resumen.perfilesVerificados)} />
        <MetricCard label="Interconsultas totales" value={String(resumen.interconsultasTotal)} />
        <MetricCard label="Invitaciones creadas" value={String(resumen.invitacionesTotal)} />
        <MetricCard label="Invitaciones reclamadas" value={String(resumen.invitacionesReclamadas)} />
        <MetricCard label="Afiliaciones activas" value={String(resumen.afiliacionesActivas)} />
      </div>

      <div className="rounded-2xl border border-edge/10 bg-surface p-4">
        <p className="mb-3 text-sm font-semibold text-ink">Verificación de perfiles — MO Conecta</p>
        {resumen.perfilesPendientes.length === 0 ? (
          <p className="text-sm text-ink/40">No hay perfiles pendientes de revisión.</p>
        ) : (
          <div className="space-y-2">
            {resumen.perfilesPendientes.map((p) => (
              <PerfilPendienteRow key={p.uid} perfil={p} onCambio={onCambio} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function PanelAdministrador() {
  const { oculto } = usePrivacidad();
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [error, setError] = useState("");
  const [clinicaEditar, setClinicaEditar] = useState<ClinicaResumen | null>(null);
  const [clinicaEliminar, setClinicaEliminar] = useState<ClinicaResumen | null>(null);
  const [clinicaVerId, setClinicaVerId] = useState<string | null>(null);
  const [accionandoId, setAccionandoId] = useState<string | null>(null);

  const cargar = () => {
    llamarApi("/api/admin/resumen")
      .then(setResumen)
      .catch((err) => setError(err instanceof Error ? err.message : "No se pudo cargar el panel."));
  };

  useEffect(() => {
    cargar();
  }, []);

  const alternarSuspension = async (clinica: ClinicaResumen) => {
    setAccionandoId(clinica.id);
    try {
      await llamarApi(`/api/admin/clinicas/${clinica.id}`, {
        method: "PATCH",
        body: JSON.stringify({ accion: clinica.estadoCuenta === "suspendida" ? "reactivar" : "suspender" }),
      });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar el estado.");
    } finally {
      setAccionandoId(null);
    }
  };

  const alternarCortesia = async (clinica: ClinicaResumen) => {
    let nota = "";
    if (clinica.cortesia) {
      if (!confirm(`¿Quitar la cortesía a ${clinica.nombre}? Volverá a depender de su plan y de su periodo de prueba.`)) return;
    } else {
      const respuesta = prompt(
        `Cortesía para ${clinica.nombre}: usará MO sin pagar y se salta el periodo de prueba.\n\nMotivo (opcional, solo lo ves tú):`,
        ""
      );
      if (respuesta === null) return;
      nota = respuesta;
    }
    setAccionandoId(clinica.id);
    try {
      await llamarApi(`/api/admin/clinicas/${clinica.id}`, {
        method: "PATCH",
        body: JSON.stringify({ accion: clinica.cortesia ? "quitar-cortesia" : "otorgar-cortesia", nota }),
      });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar la cortesía.");
    } finally {
      setAccionandoId(null);
    }
  };

  const [aviso, setAviso] = useState("");
  const [avisoFallo, setAvisoFallo] = useState("");

  /** Manda por correo el aviso de la promoción a este consultorio. Si ya se le había avisado, pide confirmar el reenvío. */
  const avisarPromocion = async (clinica: ClinicaResumen) => {
    const yaAvisado = clinica.avisoAnioGratisEl
      ? ` Ya se le avisó el ${formatFecha(clinica.avisoAnioGratisEl)}; esto se lo manda otra vez.`
      : "";
    if (!confirm(`Se enviará un correo a ${clinica.nombre} (${clinica.correoContacto}) avisándole de la promoción del año gratis.${yaAvisado} ¿Enviar?`)) return;
    setAccionandoId(clinica.id);
    setAviso("");
    setAvisoFallo("");
    try {
      const r = await llamarApi(`/api/admin/clinicas/${clinica.id}`, { method: "PATCH", body: JSON.stringify({ accion: "avisar-anio-gratis" }) });
      setAviso(`Correo enviado a ${r.correo ?? clinica.correoContacto}.`);
      cargar();
    } catch (err) {
      // Aviso local: un fallo al enviar un correo no debe tapar todo el panel.
      setAvisoFallo(err instanceof Error ? err.message : "No se pudo enviar el aviso.");
    } finally {
      setAccionandoId(null);
    }
  };

  const otorgarFundadora = async (clinica: ClinicaResumen) => {
    if (!confirm(`¿Otorgar Clínica Fundadora (90 días) a ${clinica.nombre}?`)) return;
    setAccionandoId(clinica.id);
    try {
      await adminOtorgarFundadoraApi(clinica.id);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo otorgar Clínica Fundadora.");
    } finally {
      setAccionandoId(null);
    }
  };

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!resumen) return <p className="text-sm text-ink/50">Cargando…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Panel de Superadministrador</h2>
        <CandadoPrivacidad />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="Consultorios registrados" value={String(resumen.consultoriosRegistrados)} />
        <MetricCard label="Usuarios totales" value={String(resumen.usuariosTotales)} />
        <MetricCard label="Suscripciones pagando" value={String(resumen.suscripcionesPagando)} />
        <MetricCard label="Ingreso mensual recurrente" value={formatMoneda(resumen.mrr)} sensible oculto={oculto} />
        <MetricCard label="ARPU" value={formatMoneda(Math.round(resumen.arpu))} sensible oculto={oculto} />
        <MetricCard label="Nuevas clínicas (mes)" value={String(resumen.nuevasDelMes)} />
        <MetricCard label="Pruebas activas" value={String(resumen.pruebasActivas)} />
        <MetricCard
          label="Pruebas vencidas"
          value={String(resumen.pruebasVencidas)}
          sub={resumen.pruebasVencidas > 0 ? "Ya deberían ver la pantalla de bloqueo" : undefined}
        />
        <MetricCard label="Cortesías" value={String(resumen.cortesias)} sub="Usan MO sin pagar ni prueba" />
        <MetricCard
          label="Año gratis"
          value={`${resumen.cupoFundadores.tomados} de ${resumen.cupoFundadores.cupo}`}
          sub={`${resumen.cupoFundadores.activa ? `Quedan ${resumen.cupoFundadores.restantes} lugares` : "Campaña cerrada"} · ${resumen.aniosGratisVigentes} vigentes · ${resumen.referidosActivados} invitaciones activadas`}
        />
        <MetricCard label="Cancelaciones" value={String(resumen.cancelaciones)} />
        <MetricCard
          label="Churn mensual"
          value={resumen.churnMensual === null ? "—" : `${resumen.churnMensual}%`}
          sub={resumen.churnMensual === null ? "Pendiente de histórico mensual" : undefined}
        />
      </div>

      <AvisoAnioGratisExistentes />
      {aviso && <p className="rounded-lg bg-success/10 px-3 py-2 text-xs text-success">{aviso}</p>}
      {avisoFallo && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{avisoFallo}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-edge/10 bg-surface p-4">
          <p className="mb-3 text-sm font-semibold text-ink">Por plan</p>
          <div className="space-y-2 text-sm">
            {planesDisponibles.map((p) => (
              <div key={p.id} className="flex items-center justify-between">
                <span className="text-ink/70">{p.nombre}</span>
                <span className="font-semibold text-ink">{resumen.porPlan[p.id] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-edge/10 bg-surface p-4">
          <p className="mb-1 text-sm font-semibold text-ink">Conversión a plan pago</p>
          <p className="text-3xl font-semibold text-ink">{resumen.conversion.toFixed(0)}%</p>
          <p className="mt-1 text-xs text-ink/40">
            {resumen.suscripcionesPagando} de {resumen.consultoriosRegistrados} consultorios registrados ya pagan
            una suscripción.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-edge/10 bg-surface">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead>
            <tr className="border-b border-edge/10 text-xs uppercase tracking-wide text-ink/40">
              <th className="px-4 py-3">Clínica</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3">Usuarios</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Suscripción</th>
              <th className="px-4 py-3">Prueba</th>
              <th className="px-4 py-3">MRR</th>
              <th className="px-4 py-3">Alta</th>
              <th className="px-4 py-3">Última actividad</th>
              <th className="px-4 py-3">Cuenta</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {resumen.clinicas.map((c) => (
              <tr key={c.id} className="border-b border-edge/5 last:border-0">
                <td className="px-4 py-3 font-medium text-ink">{c.nombre}</td>
                <td className="px-4 py-3 text-ink/60">
                  <p>{c.correoContacto || "—"}</p>
                  {c.whatsapp ? (
                    <a
                      href={`https://wa.me/52${c.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                      title="Abrir WhatsApp con este consultorio"
                      className="text-xs text-success hover:underline"
                    >
                      WhatsApp {c.whatsapp}
                    </a>
                  ) : (
                    <p className="text-xs text-ink/30">Sin WhatsApp</p>
                  )}
                </td>
                <td className="px-4 py-3 text-ink/60">{c.usuarios}</td>
                <td className="px-4 py-3 text-ink/60">{planesDisponibles.find((p) => p.id === c.planActivo)?.nombre}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estadoSuscripcionLabel[c.estadoSuscripcion].clase}`}>
                    {estadoSuscripcionLabel[c.estadoSuscripcion].texto}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {c.cortesia ? (
                    <span title={c.cortesiaNota || "Acceso de cortesía"} className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
                      Cortesía
                    </span>
                  ) : c.anioGratis ? (
                    <span
                      title={`Año gratis hasta ${c.anioGratisHasta ?? ""}${c.fundador ? " · Fundador" : ""}${c.referidosActivados > 0 ? ` · ${c.referidosActivados} invitados activos` : ""}`}
                      className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success"
                    >
                      Año gratis
                    </span>
                  ) : c.planActivo !== "prueba" ? (
                    <span className="text-ink/30">—</span>
                  ) : c.pruebaVencida ? (
                    <span className="rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold text-danger">
                      Vencida hace {Math.abs(c.diasRestantesPrueba ?? 0)}d
                    </span>
                  ) : (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        (c.diasRestantesPrueba ?? 0) <= 3 ? "bg-warning/10 text-warning" : "bg-ink/10 text-ink/60"
                      }`}
                    >
                      {c.diasRestantesPrueba}d restantes
                    </span>
                  )}
                </td>
                <td className={`px-4 py-3 text-ink/60 ${oculto ? "blur-[6px] select-none" : ""}`}>
                  {oculto ? "••••••" : formatMoneda(c.mrr)}
                </td>
                <td className="px-4 py-3 text-ink/60">{formatFecha(c.creadoEl)}</td>
                <td className="px-4 py-3 text-ink/60">{formatFecha(c.ultimaActividad)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estadoCuentaLabel[c.estadoCuenta].clase}`}>
                    {estadoCuentaLabel[c.estadoCuenta].texto}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => setClinicaVerId(c.id)} className="text-xs font-semibold text-ink/50 hover:text-ink">
                      Ver
                    </button>
                    <button onClick={() => setClinicaEditar(c)} className="text-xs font-semibold text-accent hover:text-accent">
                      Editar
                    </button>
                    <button
                      onClick={() => alternarSuspension(c)}
                      disabled={accionandoId === c.id}
                      className="text-xs font-semibold text-warning hover:text-warning disabled:opacity-40"
                    >
                      {c.estadoCuenta === "suspendida" ? "Reactivar" : "Suspender"}
                    </button>
                    <button onClick={() => setClinicaEliminar(c)} className="text-xs text-danger/60 hover:text-danger">
                      Eliminar
                    </button>
                    <button
                      onClick={() => avisarPromocion(c)}
                      disabled={accionandoId === c.id || !c.puedeAvisarAnioGratis}
                      title={
                        !c.puedeAvisarAnioGratis
                          ? c.tipoCuenta === "clinica"
                            ? "Es cuenta de clínica: la promoción es solo para consultorios"
                            : "Ya no puede reclamar el año gratis (lo tiene, paga o tiene cortesía)"
                          : c.avisoAnioGratisEl
                            ? `Ya se le avisó el ${formatFecha(c.avisoAnioGratisEl)}. Puedes reenviarlo.`
                            : "Enviarle un correo avisándole de la promoción del año gratis"
                      }
                      className="text-xs font-semibold text-accent hover:text-accent disabled:opacity-30"
                    >
                      {c.avisoAnioGratisEl ? "Avisado ✓" : "Avisar"}
                    </button>
                    <button
                      onClick={() => alternarCortesia(c)}
                      disabled={accionandoId === c.id}
                      title={c.cortesia ? "Quitar el acceso de cortesía (volverá a aplicar la prueba o su plan)" : "Dar acceso de cortesía: usa MO sin pagar y se salta la prueba"}
                      className="text-xs font-semibold text-success hover:text-success disabled:opacity-40"
                    >
                      {c.cortesia ? "Quitar cortesía" : "Cortesía"}
                    </button>
                    <button
                      onClick={() => otorgarFundadora(c)}
                      disabled={accionandoId === c.id}
                      title="Otorgar Clínica Fundadora de MO Conecta (90 días)"
                      className="text-xs font-semibold text-accent/70 hover:text-accent disabled:opacity-40"
                    >
                      Fundadora
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MoConectaSeccion resumen={resumen.moConecta} onCambio={cargar} />

      <div className="rounded-2xl border border-edge/10 bg-surface p-4">
        <p className="mb-3 text-sm font-semibold text-ink">Sugerencias recibidas</p>
        {resumen.sugerencias.length === 0 ? (
          <p className="text-sm text-ink/40">Todavía no hay sugerencias enviadas.</p>
        ) : (
          <div className="space-y-2">
            {resumen.sugerencias.map((s) => (
              <div key={s.id} className="rounded-xl border border-edge/10 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-ink">
                    {s.clinicNombre} · <span className="text-ink/50">{s.autor}</span>
                  </p>
                  <span className="text-xs text-ink/40">
                    {categoriaLabel[s.categoria]} · {formatFecha(s.fecha)}
                  </span>
                </div>
                <p className="mt-1 text-ink/70">{s.mensaje}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {clinicaEditar && (
        <EditarPlanModal clinica={clinicaEditar} onClose={() => setClinicaEditar(null)} onGuardado={cargar} />
      )}
      {clinicaEliminar && (
        <EliminarClinicaModal clinica={clinicaEliminar} onClose={() => setClinicaEliminar(null)} onEliminado={cargar} />
      )}
      {clinicaVerId && <DetalleClinicaModal clinicId={clinicaVerId} onClose={() => setClinicaVerId(null)} />}
    </div>
  );
}
