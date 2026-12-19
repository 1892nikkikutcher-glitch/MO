"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fechaDeHoyLarga, fechaYLugar, lugarDelEncabezado, msHastaMedianoche, tituloYNombre } from "@/lib/encabezadoClinica";
import { sedePrincipal } from "@/lib/sedesBloques";
import { addDays, toISODate } from "@/lib/agendaHelpers";
import { etiquetaRolClinica, moduloVisibleParaRol } from "@/lib/permisosRol";
import { useLadoNavegacion } from "@/lib/useLadoNavegacion";
import { ladoOpuesto } from "@/lib/ladoNavegacion";
import { auth } from "@/lib/firebase";
import BottomNav, { navItems } from "./BottomNav";
import { categoriaSugerenciaOptions, diasRestantesDePrueba, DURACION_PRUEBA_DIAS, pruebaVencida, tieneCortesia, type CategoriaSugerencia } from "@/lib/patientData";
import { anioGratisVigente, diasRestantesAnioGratis, tieneAccesoSinPagar } from "@/lib/anioGratis";
import GestorAnioGratis from "@/components/GestorAnioGratis";
import { INICIO_DEL_COBRO, MO_ES_GRATIS, REFERIDOS } from "@/lib/planesConfig";
import Inicio from "./pages/Inicio";
import Pacientes from "./pages/Pacientes";
import Agenda from "./pages/Agenda";
import Recetas from "./pages/Recetas";
import PerfilDoctor from "./pages/PerfilDoctor";
import Colaboradores from "./pages/Colaboradores";
import RespaldoClinica from "./pages/RespaldoClinica";
import Metas from "./pages/Metas";
import PresupuestoGastos from "./pages/PresupuestoGastos";
import Membresias from "./pages/Membresias";
import Cashback from "./pages/Cashback";
import Facturacion from "./pages/Facturacion";
import BuscadorPlataforma from "./BuscadorPlataforma";
import Asistencia from "./pages/Asistencia";
import Procedimientos from "./pages/Procedimientos";
import HistorialClinicoAdmin from "./pages/HistorialClinicoAdmin";
import Medicamentos from "./pages/Medicamentos";
import FormatosWhatsApp from "./pages/FormatosWhatsApp";
import AdministracionContratoOrtodoncia from "./pages/AdministracionContratoOrtodoncia";
import AdministracionConsentimientos from "./pages/AdministracionConsentimientos";
import Planes from "./pages/Planes";
import Documentos from "./pages/Documentos";
import Gastos from "./pages/Gastos";
import RegulacionSanitaria from "./pages/RegulacionSanitaria";
import Rpbi from "./pages/Rpbi";
import MantenimientoEquipos from "./pages/MantenimientoEquipos";
import Contabilidad from "./pages/Contabilidad";
import Educacion from "./pages/Educacion";
import DepositoDental from "./pages/DepositoDental";
import CentroRadiodiagnostico from "./pages/CentroRadiodiagnostico";
import LaboratorioDental from "./pages/LaboratorioDental";
import ProximamenteStub from "./pages/ProximamenteStub";
import Inventario from "./pages/Inventario";
import Contrasena from "./pages/Contrasena";
import ReportePagos from "./pages/ReportePagos";
import ReporteDevoluciones from "./pages/ReporteDevoluciones";
import BitacoraCitas from "./pages/BitacoraCitas";
import ReporteProcedimientos from "./pages/ReporteProcedimientos";
import MedicosPacientes from "./pages/MedicosPacientes";
import BorrarCitas from "./pages/BorrarCitas";
import Papelera from "./pages/Papelera";
import Clasificacion from "./pages/Clasificacion";
import Recordatorios from "./pages/Recordatorios";
import Consultorio from "./pages/Consultorio";
import Marketing from "./pages/Marketing";
import Catalogos from "./pages/Catalogos";
import ReporteEncuestas from "./pages/ReporteEncuestas";
import Comisiones from "./pages/Comisiones";
import AvisoPrivacidad from "./pages/AvisoPrivacidad";
import Aseguradoras from "./pages/Aseguradoras";
import SeguimientoAsistencia from "./pages/SeguimientoAsistencia";
import ReporteCorteDiario from "./pages/ReporteCorteDiario";
import ReporteCorteCaja from "./pages/ReporteCorteCaja";
import ReporteEvaluacionSemanal from "./pages/ReporteEvaluacionSemanal";
import ReportePorcentajes from "./pages/ReportePorcentajes";
import ReporteCierreDelDia from "./pages/ReporteCierreDelDia";
import ReporteGraficas from "./pages/ReporteGraficas";
import ReporteCP from "./pages/ReporteCP";
import ReporteSaldosPendientes from "./pages/ReporteSaldosPendientes";
import ReportePresupuestos from "./pages/ReportePresupuestos";
import ReporteOts from "./pages/ReporteOts";
import ReporteDomiciliacion from "./pages/ReporteDomiciliacion";
import GlobalAgregarPago from "./GlobalAgregarPago";
import GlobalNuevoPaciente from "./GlobalNuevoPaciente";
import PanelAdministrador from "./pages/PanelAdministrador";
import AsistenteFlotante from "./AsistenteFlotante";
import CompartirMoModal, { CompartirIcon } from "./CompartirMoModal";
import TutorialInicio from "./TutorialInicio";
import GuiaPrimerPaciente, { EVENTO_INICIAR_GUIA } from "./GuiaPrimerPaciente";
import type { DestinoTutorial } from "@/lib/tutorialInicio";
import { PatientDataProvider, usePatientData } from "@/context/PatientDataContext";
import { useTheme, type TemaPreferencia } from "@/context/ThemeContext";
import { PrivacidadProvider } from "@/context/PrivacidadContext";
import { MoConectaProvider, useMoConecta } from "@/context/MoConectaContext";
import { casosPorAtender } from "@/lib/casosConectados";
import MoConecta from "./pages/MoConecta";
import SelectorClinica from "./SelectorClinica";
import UnirseAClinicaDialog from "./UnirseAClinicaDialog";
import { codigoDeLaLiga } from "@/lib/unionClinica";
import { BotonCampana, PanelAvisos } from "./conecta/AvisosConecta";
import { interconsultaDeLaLiga } from "@/lib/notificacionesConecta";

const paginasConstruidas = new Set([
  "inicio",
  "pacientes",
  "agenda",
  "recetas",
  "administracion-perfil",
  "administracion-colaboradores",
  "administracion-respaldo",
  "administracion-metas",
  "administracion-presupuesto-gastos",
  "administracion-formatos-whatsapp",
  "administracion-contrato-ortodoncia",
  "administracion-consentimientos",
  "membresias",
  "cashback",
  "facturacion",
  "asistencia",
  "administracion-procedimientos",
  "administracion-historial-clinico",
  "administracion-medicamentos",
  "administracion-catalogos",
  "reportes-encuestas",
  "planes",
  "documentos",
  "gastos",
  "regulacion-sanitaria",
  "rpbi",
  "mantenimiento-equipos",
  "inventario",
  "contabilidad",
  "educacion",
  "deposito-dental",
  "centro-radiodiagnostico",
  "laboratorio-dental",
  "contrasena",
  "reportes-bitacora-citas",
  "reportes-procedimientos",
  "administracion-medicos-pacientes",
  "administracion-borrar-citas",
  "administracion-papelera",
  "reportes-clasificacion",
  "reportes-recordatorios",
  "administracion-consultorio",
  "administracion-marketing",
  "administracion-comisiones",
  "reportes-aviso-privacidad",
  "reportes-aseguradoras",
  "reportes-seguimiento-asistencia",
  "reportes-pagos",
  "reportes-devoluciones",
  "reportes-corte-diario",
  "reportes-corte-caja",
  "reportes-porcentajes",
  "reportes-evaluacion-semanal",
  "reportes-cierre-del-dia",
  "reportes-graficas",
  "reportes-cp",
  "reportes-saldos-pendientes",
  "reportes-presupuestos",
  "reportes-ots",
  "reportes-domiciliacion",
  "panel-admin",
  "mo-conecta",
]);

const quickActions = [
  { key: "pacientes", pageId: "pacientes", label: "Nuevo Paciente", color: "amber" },
  { key: "agenda", pageId: "agenda", label: "Agenda", color: "amber" },
  { key: "nueva-cita", pageId: "agenda", label: "Nueva Cita", color: "amber", badge: "+" },
  { key: "material", pageId: "deposito-dental", label: "Depósito Dental", color: "amber" },
  { key: "membresias", pageId: "membresias", label: "Nueva Membresía", color: "amber" },
  { key: "gastos", pageId: "gastos", label: "Registrar Pago", color: "green" },
] as const;

const categoriaSugerenciaLabel: Record<CategoriaSugerencia, string> = {
  sugerencia: "Sugerencia",
  problema: "Problema",
  nueva_funcion: "Nueva función",
  facturacion: "Facturación",
  instalacion: "Instalación asistida",
  otro: "Otro",
};

function SugerenciaModal({ onClose }: { onClose: () => void }) {
  const [categoria, setCategoria] = useState<CategoriaSugerencia>("sugerencia");
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");

  const enviar = async () => {
    if (!mensaje.trim()) return;
    setEnviando(true);
    setError("");
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/sugerencias", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify({ categoria, mensaje: mensaje.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo enviar.");
      setEnviado(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
        {enviado ? (
          <>
            <h3 className="text-base font-semibold text-ink">¡Gracias por tu sugerencia!</h3>
            <p className="mt-2 text-sm text-ink/70">Ya la recibimos y la vamos a revisar.</p>
            <button
              onClick={onClose}
              className="mt-6 w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent hover:bg-accent/25"
            >
              Cerrar
            </button>
          </>
        ) : (
          <>
            <h3 className="text-base font-semibold text-ink">Enviar sugerencia</h3>
            <p className="mt-1 text-xs text-ink/50">Cuéntanos qué mejorarías, un problema, o lo que necesites.</p>

            <label className="mb-1 mt-4 block text-xs font-medium text-ink/60">Categoría</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaSugerencia)}
              className="w-full rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60"
            >
              {categoriaSugerenciaOptions.map((c) => (
                <option key={c} value={c}>
                  {categoriaSugerenciaLabel[c]}
                </option>
              ))}
            </select>

            <label className="mb-1 mt-4 block text-xs font-medium text-ink/60">Mensaje</label>
            <textarea
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              rows={4}
              className="w-full resize-none rounded-lg border border-edge/10 bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent/60"
            />

            {error && <p className="mt-2 text-xs text-danger">{error}</p>}

            <div className="mt-6 flex gap-3">
              <button onClick={onClose} className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 hover:bg-surface">
                Cancelar
              </button>
              <button
                onClick={enviar}
                disabled={!mensaje.trim() || enviando}
                className="flex-1 rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-40"
              >
                {enviando ? "Enviando…" : "Enviar"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SunIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6 19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4 19 5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ícono de "barra lateral": una ventana con el panel del lado en que está la barra. */
function UnirseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path d="M3 21v-1.5A4.5 4.5 0 0 1 7.5 15h3A4.5 4.5 0 0 1 15 19.5V21M9 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM18 8v6M15 11h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BarraLateralIcon({ lado }: { lado: "izquierda" | "derecha" }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x={lado === "izquierda" ? "5.5" : "15.5"} y="6.5" width="3" height="11" rx="1" fill="currentColor" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SistemaIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM9 21h6M12 17v4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M12 2 4 5v6c0 5 3.4 8.7 8 11 4.6-2.3 8-6 8-11V5l-8-3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <path
        d="M4 4h16v12H7l-3 3V4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function InvitePrompt() {
  const { pendingInvite, aceptarInvite, rechazarInvite } = usePatientData();
  const [enviando, setEnviando] = useState(false);
  if (!pendingInvite) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6 text-center">
        <h3 className="text-base font-semibold text-ink">Invitación de clínica</h3>
        <p className="mt-2 text-sm text-ink/70">
          Te invitaron a colaborar en{" "}
          <span className="font-semibold text-accent">
            {pendingInvite.nombreClinica || "una clínica"}
          </span>{" "}
          como <span>{etiquetaRolClinica[pendingInvite.role] ?? pendingInvite.role}</span>.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={rechazarInvite}
            className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
          >
            Ahora no
          </button>
          <button
            onClick={async () => {
              setEnviando(true);
              await aceptarInvite();
              setEnviando(false);
            }}
            disabled={enviando}
            className="flex-1 rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25 disabled:opacity-40"
          >
            {enviando ? "Uniendo…" : "Unirme"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Recordatorio de confidencialidad — una vez por sesión de inicio de
 * sesión (sessionStorage, no localStorage: reaparece si cierran sesión y
 * vuelven a entrar, pero no en cada recarga/navegación mientras siguen
 * adentro). Se muestra antes de que el dentista capture cualquier dato. */
function AvisoConfidencialidad({ onListo }: { onListo: () => void }) {
  const [visible, setVisible] = useState(false);
  const [noMostrarDeNuevo, setNoMostrarDeNuevo] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    if (localStorage.getItem(`avisoConfidencialidadOculto:${uid}`)) {
      onListo();
      return;
    }
    if (!sessionStorage.getItem(`avisoConfidencialidadVisto:${uid}`)) setVisible(true);
    else onListo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cerrar() {
    const uid = auth.currentUser?.uid;
    if (uid) {
      sessionStorage.setItem(`avisoConfidencialidadVisto:${uid}`, "1");
      if (noMostrarDeNuevo) localStorage.setItem(`avisoConfidencialidadOculto:${uid}`, "1");
    }
    setVisible(false);
    onListo();
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-edge/10 bg-modal p-6">
        <h3 className="text-base font-semibold text-ink">Antes de continuar</h3>
        <p className="mt-3 text-sm text-ink/70">
          Tanto tu información como consultorio como los datos de tus pacientes se manejan de forma privada en MO:
          solo tu cuenta y tu equipo autorizado tienen acceso a tu expediente clínico, protegido por las reglas de
          seguridad de la plataforma.
        </p>
        <p className="mt-2 text-sm text-ink/70">
          Si compartes un caso mediante MO Conecta, solo el colega que tú elijas — verificado por su correo — puede
          verlo.
        </p>
        <p className="mt-2 text-xs text-ink/50">
          Este aviso es un recordatorio de cómo protege tus datos la plataforma; no sustituye el aviso de privacidad
          que debes tener con tus pacientes conforme a la ley aplicable (LFPDPPP y demás normativa vigente).
        </p>
        <label className="mt-4 flex items-center gap-2 text-sm text-ink/70">
          <input type="checkbox" checked={noMostrarDeNuevo} onChange={(e) => setNoMostrarDeNuevo(e.target.checked)} />
          No volver a mostrar este mensaje
        </label>
        <button
          onClick={cerrar}
          className="mt-5 w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-opacity hover:bg-accent/25"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

/** Aviso de conexión — visible en toda la app (no solo en Notas de
 * Evolución, que ya tiene su propio indicador de guardado más detallado).
 * Firestore sigue funcionando sin internet gracias a la caché persistente
 * activada en firebase.ts: esto solo hace visible ese hecho para que el
 * usuario sepa que puede seguir trabajando con confianza en vez de asumir
 * que la app "no sirve" sin señal, como pasó en el depósito dental. */
function IndicadorSinConexion() {
  const [online, setOnline] = useState(true);
  const [reconectado, setReconectado] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    function marcarOnline() {
      setOnline(true);
      setReconectado(true);
      setTimeout(() => setReconectado(false), 4000);
    }
    function marcarOffline() {
      setOnline(false);
    }
    window.addEventListener("online", marcarOnline);
    window.addEventListener("offline", marcarOffline);
    return () => {
      window.removeEventListener("online", marcarOnline);
      window.removeEventListener("offline", marcarOffline);
    };
  }, []);

  if (online && !reconectado) return null;

  return (
    <div
      className={`fixed inset-x-0 top-0 z-[95] flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold text-black print:hidden ${
        online ? "bg-success" : "bg-warning"
      }`}
    >
      {online
        ? "Conexión restablecida — sincronizando cambios pendientes…"
        : "Sin conexión — puedes consultar lo que ya cargaste y registrar pagos, citas y notas: se guardan en este dispositivo y se sincronizan solos al volver la señal. Devoluciones, fotos, firmas y MO Conecta necesitan conexión."}
    </div>
  );
}

function QuickActionsBar({
  isLight,
  onNavigate,
  onOpenPago,
  onOpenNuevoPaciente,
}: {
  isLight: boolean;
  onNavigate: (pageId: string) => void;
  onOpenPago: () => void;
  onOpenNuevoPaciente: () => void;
}) {
  const { puedeCobrar, abrirNuevaCitaDesdeInicio } = usePatientData();
  const visibles = quickActions.filter((action) => action.key !== "gastos" || puedeCobrar);

  const manejarClick = (key: (typeof quickActions)[number]["key"], pageId: string) => {
    if (key === "gastos") return onOpenPago();
    if (key === "pacientes") return onOpenNuevoPaciente();
    if (key === "nueva-cita") return abrirNuevaCitaDesdeInicio();
    return onNavigate(pageId);
  };

  return (
    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
      {visibles.map((action) => {
        // Si pageId es un hijo de un submenú (ej. "deposito-dental" bajo
        // "Proveedores"), los hijos no tienen ícono propio — se usa el del
        // padre en su lugar.
        const icon =
          navItems.find((item) => item.id === action.pageId)?.icon ??
          navItems.find((item) => "children" in item && item.children?.some((c) => c.id === action.pageId))?.icon;
        const badge = "badge" in action ? action.badge : undefined;
        return (
          <button
            key={action.key}
            onClick={() => manejarClick(action.key, action.pageId)}
            title={action.label}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-surface ${
              action.color === "green"
                ? "text-success/80 hover:text-success"
                : "text-accent/70 hover:text-accent"
            }`}
            style={
              isLight
                ? undefined
                : {
                    textShadow:
                      action.color === "green"
                        ? "0 0 8px rgba(74,222,128,0.4)"
                        : "0 0 8px rgba(73,184,174,0.4)",
                  }
            }
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="shrink-0">
              {icon}
            </svg>
            {badge && (
              <span
                className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold leading-none text-white"
                style={{ boxShadow: "0 0 6px rgba(73,184,174,0.7)" }}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Pantalla que reemplaza todo el dashboard cuando la clínica está
 * suspendida/cancelada desde el Panel de administrador — es el mecanismo
 * principal para revocar acceso (ver ClinicInfo.estadoCuenta), en vez de
 * borrar el registro de la clínica. Cada clínica ya puede leer su propio
 * doc clinics/{clinicId} con las reglas actuales, no requiere reglas
 * nuevas. */
function CuentaSuspendida({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app px-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-8 text-center">
        <h2 className="text-lg font-semibold text-ink">Tu cuenta está suspendida</h2>
        <p className="mt-2 text-sm text-ink/60">
          El acceso a esta clínica está pausado por el momento. Contacta a soporte si crees que es un error.
        </p>
        <button
          onClick={onLogout}
          className="mt-6 w-full rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

/** Pantalla que reemplaza todo el dashboard cuando la prueba gratuita de
 * 14 días ya se cumplió y la clínica sigue en plan "prueba" — la única
 * salida es "Ver planes", que deja pasar SOLO a esa página (ver el check
 * de activePage !== "planes" más abajo) para que de verdad se pueda pagar
 * y salir del bloqueo por cuenta propia, sin depender de que un admin
 * intervenga (a diferencia de CuentaSuspendida, que si depende de eso). */
function PruebaVencida({ onVerPlanes, onLogout }: { onVerPlanes: () => void; onLogout: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app px-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-8 text-center">
        <h2 className="text-lg font-semibold text-ink">Tu periodo de prueba terminó</h2>
        <p className="mt-2 text-sm text-ink/60">
          Tus {DURACION_PRUEBA_DIAS} días de prueba gratuita ya se cumplieron. Elige un plan para seguir usando MO
          sin interrupciones.
        </p>
        <button
          onClick={onVerPlanes}
          className="mt-6 w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
        >
          Ver planes
        </button>
        <button onClick={onLogout} className="mt-2 w-full py-1 text-xs text-ink/40 transition-colors hover:text-ink/70">
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

function SelectorTemaModal({
  preferencia,
  onSeleccionar,
  onClose,
}: {
  preferencia: TemaPreferencia;
  onSeleccionar: (valor: TemaPreferencia) => void;
  onClose: () => void;
}) {
  const opciones: { valor: TemaPreferencia; label: string; icon: React.ReactNode }[] = [
    { valor: "light", label: "Claro", icon: <SunIcon /> },
    { valor: "dark", label: "Oscuro", icon: <MoonIcon /> },
    { valor: "system", label: "Sistema", icon: <SistemaIcon /> },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
        <h3 className="text-base font-semibold text-ink">Apariencia</h3>
        <p className="mt-1 text-xs text-ink/50">Elige cómo se ve MO en este dispositivo.</p>
        <div className="mt-4 space-y-2">
          {opciones.map((op) => (
            <button
              key={op.valor}
              onClick={() => {
                onSeleccionar(op.valor);
                onClose();
              }}
              className={`flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors ${
                preferencia === op.valor
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-edge/15 text-ink/70 hover:bg-surface"
              }`}
            >
              {op.icon}
              {op.label}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          className="mt-4 w-full rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/70 transition-colors hover:bg-surface"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

/** Quién administra la clínica, la fecha de hoy y dónde trabaja (después de la fecha). La fecha se pone al montar (no en el servidor, para no
 * chocar con la hidratación) y se refresca sola a medianoche. */
function IdentidadYFecha({ administrador, lugar }: { administrador: string; lugar: string }) {
  const [hoy, setHoy] = useState<Date | null>(null);
  useEffect(() => {
    setHoy(new Date());
    let temporizador: ReturnType<typeof setTimeout>;
    const programar = () => {
      temporizador = setTimeout(() => {
        setHoy(new Date());
        programar();
      }, msHastaMedianoche(new Date()) + 1000);
    };
    programar();
    return () => clearTimeout(temporizador);
  }, []);
  const linea2 = fechaYLugar(hoy ? fechaDeHoyLarga(hoy) : "", lugar);
  if (!administrador && !linea2) return null;
  return (
    <div className="hidden min-w-0 shrink-0 flex-col leading-tight sm:flex lg:hidden min-[1400px]:flex" suppressHydrationWarning>
      {administrador && <span className="truncate text-sm font-semibold text-ink/80">{administrador}</span>}
      {linea2 && <span className="truncate text-[11px] text-ink/50">{linea2}</span>}
    </div>
  );
}

function DashboardBody({
  activePage,
  setActivePage,
  showRegistrarPago,
  setShowRegistrarPago,
  showNuevoPaciente,
  setShowNuevoPaciente,
  userEmail,
  onLogout,
  esAdmin,
}: {
  activePage: string;
  setActivePage: (id: string) => void;
  showRegistrarPago: boolean;
  setShowRegistrarPago: (open: boolean) => void;
  showNuevoPaciente: boolean;
  setShowNuevoPaciente: (open: boolean) => void;
  userEmail: string;
  onLogout: () => void;
  esAdmin: boolean;
}) {
  const { clinicInfo, suscripcion, membresiasDisponibles, seleccionarClinica, miRol, puedeEliminar, citas, recursos, sedes, irAPagina, confirmarSalirSinGuardar, setCambiosSinGuardar } = usePatientData();
  // Junto a la fecha va lo escrito en Consultorio o, si está vacío, la sede donde más se atiende (citas de los últimos 6 meses en adelante).
  const lugarEncabezado = useMemo(
    () =>
      lugarDelEncabezado(
        clinicInfo?.ciudad,
        sedePrincipal(citas, recursos, sedes, toISODate(addDays(new Date(), -180)))?.nombre
      ),
    [clinicInfo?.ciudad, citas, recursos, sedes]
  );
  const { casosRecibidos, uid: miUidConecta, novedades: novedadesConecta, prepararAperturaDeInterconsulta } = useMoConecta();
  // La campana de avisos y la apertura directa de una interconsulta (desde un aviso o desde el enlace de la invitación).
  const [mostrarAvisos, setMostrarAvisos] = useState(false);
  const [claveConecta, setClaveConecta] = useState(0);
  function abrirInterconsulta(id: string) {
    prepararAperturaDeInterconsulta(id);
    setClaveConecta((k) => k + 1);
    irAPagina("mo-conecta");
  }
  useEffect(() => {
    const id = interconsultaDeLaLiga(window.location.search);
    if (!id) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("conecta");
    window.history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
    abrirInterconsulta(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const porAtenderConecta = casosPorAtender(casosRecibidos, miUidConecta).length + novedadesConecta.length;
  // De qué lado va la barra lateral (solo computadora): preferencia de cada usuario.
  const [ladoNav, setLadoNav] = useLadoNavegacion(miUidConecta);
  const paginaPermitida = moduloVisibleParaRol(miRol, activePage);
  const { resuelto: temaResuelto, preferencia: temaPreferencia, setPreferencia: setTemaPreferencia } = useTheme();
  const isLight = temaResuelto === "light";
  const [mostrarSugerencia, setMostrarSugerencia] = useState(false);
  const [mostrarCompartir, setMostrarCompartir] = useState(false);
  const [mostrarSelectorClinica, setMostrarSelectorClinica] = useState(false);
  // Unirse a una clínica con su código: se abre a mano (botón del encabezado) o solo, si la sesión llegó desde el QR/liga
  // de una clínica (`?unirse=CODIGO`), con el código ya escrito.
  const [dialogoUnirse, setDialogoUnirse] = useState<{ codigo?: string } | null>(null);
  useEffect(() => {
    const codigo = codigoDeLaLiga(window.location.search);
    if (!codigo) return;
    setDialogoUnirse({ codigo });
    const url = new URL(window.location.href);
    url.searchParams.delete("unirse");
    window.history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
  }, []);
  const [mostrarSelectorTema, setMostrarSelectorTema] = useState(false);
  // Comparten esquina: el Asistente se esconde mientras el abanico de
  // navegación está abierto, así que ambos necesitan enterarse del mismo
  // estado — vive aquí, controlado, en vez de duplicarse en cada uno.
  const [fanAbierto, setFanAbierto] = useState(false);

  // Carrusel infinito del header: el contenido se repite 3 veces seguidas
  // (idénticas) y arranca a la mitad, en la copia de en medio — así hay una
  // copia de sobra a cada lado como colchón. Al acercarse al principio o al
  // final, salta sin transición una copia completa hacia el lado contrario:
  // como las tres copias son pixel-idénticas, el salto no se nota, y se
  // siente como si nunca se acabara. `scroll` (no un handler de arrastre)
  // porque esto debe funcionar igual con scroll nativo del dedo, rueda del
  // mouse o cualquier otro método — no solo con un arrastre reconocido a mano.
  //
  // El truco SOLO tiene sentido si una copia es más ancha que la ventana
  // visible (por eso sirve en celular) — en una ventana ancha de escritorio
  // una sola copia ya cabe completa, y triplicar el contenido ahí solo
  // muestra 2-3 copias del header a la vez (botones repetidos, varios
  // "Cerrar sesión"). `necesitaCarrusel` mide la copia real en el DOM
  // (nunca `el.scrollWidth` completo, que ya incluiría las 3 copias y
  // nunca podría "des-activarse" al ensanchar la ventana) y decide cuántas
  // copias renderizar.
  const headerScrollRef = useRef<HTMLDivElement>(null);
  const [necesitaCarrusel, setNecesitaCarrusel] = useState(false);

  useLayoutEffect(() => {
    const el = headerScrollRef.current;
    if (!el) return;
    function medir() {
      if (!el) return;
      const primeraCopia = el.firstElementChild as HTMLElement | null;
      if (!primeraCopia) return;
      setNecesitaCarrusel(primeraCopia.scrollWidth > el.clientWidth + 1);
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [esAdmin]);

  useEffect(() => {
    const el = headerScrollRef.current;
    if (!el || !necesitaCarrusel) return;
    const anchoUnaCopia = () => el.scrollWidth / 3;
    el.scrollLeft = anchoUnaCopia();
    function onScroll() {
      if (!el) return;
      const ancho = anchoUnaCopia();
      if (ancho <= 0) return;
      if (el.scrollLeft <= 0) el.scrollLeft += ancho;
      else if (el.scrollLeft >= ancho * 2) el.scrollLeft -= ancho;
    }
    el.addEventListener("scroll", onScroll);

    // Con mouse (computadora) el dedo no existe: la rueda del mouse mueve la barra de lado a lado
    // y también se puede arrastrar con el botón presionado, igual que en el celular.
    function onWheel(e: WheelEvent) {
      if (!el) return;
      // Un gesto horizontal (trackpad) ya lo mueve el navegador; solo traducimos la rueda vertical.
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
    let arrastre: { x: number; scroll: number; movido: boolean } | null = null;
    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0 || !el) return;
      arrastre = { x: e.clientX, scroll: el.scrollLeft, movido: false };
    }
    function onMouseMove(e: MouseEvent) {
      if (!arrastre || !el) return;
      const dx = e.clientX - arrastre.x;
      if (!arrastre.movido && Math.abs(dx) < 5) return;
      arrastre.movido = true;
      el.style.cursor = "grabbing";
      el.scrollLeft = arrastre.scroll - dx;
    }
    function onMouseUp() {
      if (!arrastre || !el) return;
      const seMovio = arrastre.movido;
      arrastre = null;
      el.style.cursor = "";
      // Si fue un arrastre, el clic que sigue al soltar no debe activar el botón que quedó debajo.
      if (seMovio) {
        const frenar = (ev: Event) => ev.stopPropagation();
        el.addEventListener("click", frenar, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", frenar, { capture: true }), 0);
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [necesitaCarrusel]);

  const etiquetaDePagina = (id: string): string =>
    id === "panel-admin"
      ? "Panel de Superadministrador"
      : id === "inicio"
        ? "Dashboard Principal"
        : navItems.find((item) => item.id === id)?.label ??
          navItems.flatMap((item) => ("children" in item ? item.children ?? [] : [])).find((child) => child.id === id)?.label ??
          "";
  const activeLabel = etiquetaDePagina(activePage);

  // Historial de páginas para la flecha de regreso: cada vez que se cambia de página (por el menú, un acceso
  // directo o lo que sea) se guarda de dónde venías; la flecha te regresa ahí.
  const historialRef = useRef<string[]>([]);
  const ultimaPaginaRef = useRef(activePage);
  const regresandoRef = useRef(false);
  const [paginaAnterior, setPaginaAnterior] = useState<string | null>(null);
  useEffect(() => {
    if (ultimaPaginaRef.current === activePage) return;
    if (regresandoRef.current) {
      regresandoRef.current = false;
    } else {
      historialRef.current.push(ultimaPaginaRef.current);
      if (historialRef.current.length > 20) historialRef.current.shift();
    }
    ultimaPaginaRef.current = activePage;
    setPaginaAnterior(historialRef.current[historialRef.current.length - 1] ?? null);
  }, [activePage]);
  // Primero se pregunta (si hay cambios sin guardar); el historial solo se toca si de verdad se sale.
  const volverAPaginaAnterior = () =>
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      const destino = historialRef.current.pop() ?? "inicio";
      regresandoRef.current = true;
      setPaginaAnterior(historialRef.current[historialRef.current.length - 1] ?? null);
      setActivePage(destino);
    });
  // La flecha sale en las pantallas que se abren desde un submenú (Reportes, Administración, Proveedores).
  const esPaginaDeSubmenu = navItems.some((item) => "children" in item && item.children?.some((c) => c.id === activePage));
  const destinoDeRegreso = paginaAnterior ?? "inicio";

  // El dueño de la plataforma nunca queda bloqueado por su propio
  // estadoCuenta — si no, una suspensión accidental de su propia clínica lo
  // dejaría sin forma de entrar al Panel de administrador para revertirla.
  if (!esAdmin && clinicInfo && (clinicInfo.estadoCuenta === "suspendida" || clinicInfo.estadoCuenta === "cancelada")) {
    return <CuentaSuspendida onLogout={onLogout} />;
  }

  // Mismo motivo que la excepción de esAdmin arriba — el dueño de la
  // plataforma nunca queda bloqueado por su propia prueba. "planes" queda
  // siempre alcanzable para poder pagar y salir del bloqueo sin ayuda de
  // un admin.
  // MO es gratis por ahora (ver planesConfig.ts): la prueba vencida no bloquea a nadie.
  // Una clínica con cortesía (la otorga el Panel de administrador) se salta la prueba: nunca ve esta pantalla.
  if (!MO_ES_GRATIS && !esAdmin && !tieneAccesoSinPagar(clinicInfo) && activePage !== "planes" && pruebaVencida(suscripcion, INICIO_DEL_COBRO)) {
    return <PruebaVencida onVerPlanes={() => setActivePage("planes")} onLogout={onLogout} />;
  }

  return (
    <PrivacidadProvider>
    <div className="min-h-screen bg-app text-ink">
      {/* El Cirujano dentista no elimina: se esconden los botones de eliminar (las reglas de Firestore y el
          candado de papeleraFirestore.ts siguen protegiendo aunque alguno quede a la vista). */}
      {!puedeEliminar && (
        <style>{`button[title^="Eliminar"], button[title^="Borrar"], button[aria-label^="Eliminar"], button[aria-label^="Borrar"] { display: none !important; }`}</style>
      )}
      <main className="min-w-0">
        <header className="relative flex h-16 items-center border-b border-edge/10 bg-nav px-3 text-ink print:hidden sm:px-6">
          {/* Un solo carrusel horizontal para TODO el header — antes las
             acciones rápidas tenían su propio scroll y el resto (panel de
             administrador, sugerencia, tema, sesión) vivía afuera, cramped
             en pantallas angostas. Ahora todo se arrastra/se desliza junto.
             Los difuminados en los bordes avisan que hay más para deslizar
             — sin esto, los últimos íconos (sugerencia, tema, cerrar
             sesión) parecían haber desaparecido en vez de solo estar fuera
             de vista. Ambos (difuminados y las copias extra "b"/"c") solo
             aparecen cuando `necesitaCarrusel` — si todo ya cabe, no hay
             nada que insinuar que se puede deslizar. */}
          {necesitaCarrusel && (
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-app to-transparent sm:w-10" />
          )}
          <div
            ref={headerScrollRef}
            className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden"
          >
            {(necesitaCarrusel ? ["a", "b", "c"] : ["a"]).map((copia) => (
              <div key={copia} className="flex shrink-0 items-center gap-2 sm:gap-4">
                {/* En teléfono y tableta el botón con texto queda hasta el final del carrusel, fuera de vista; aquí va un ícono al principio. */}
                <button
                  onClick={() => setMostrarCompartir(true)}
                  title="Compartir MO"
                  aria-label="Compartir MO por WhatsApp, redes sociales o enlace"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 text-accent transition-colors hover:bg-accent/20 xl:hidden"
                >
                  <CompartirIcon />
                </button>
                <QuickActionsBar
                  isLight={isLight}
                  onNavigate={irAPagina}
                  onOpenPago={() => setShowRegistrarPago(true)}
                  onOpenNuevoPaciente={() => setShowNuevoPaciente(true)}
                />

                <span className="h-6 w-px shrink-0 bg-edge/10" />

                {esAdmin && (
                  <button
                    onClick={() => irAPagina("panel-admin")}
                    title="Panel de Superadministrador"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-surface hover:text-ink ${
                      activePage === "panel-admin" ? "text-accent" : "text-ink/60"
                    }`}
                  >
                    <ShieldIcon />
                  </button>
                )}
                <BotonCampana onClick={() => setMostrarAvisos(true)} />
                <button
                  onClick={() => setMostrarSugerencia(true)}
                  title="Enviar sugerencia"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-surface hover:text-ink"
                >
                  <MessageIcon />
                </button>
                <button
                  onClick={() => setLadoNav(ladoOpuesto(ladoNav))}
                  title={`Mover el menú de navegación a la ${ladoOpuesto(ladoNav)}`}
                  aria-label={`Mover el menú de navegación a la ${ladoOpuesto(ladoNav)}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-surface hover:text-ink"
                >
                  <BarraLateralIcon lado={ladoNav} />
                </button>
                <button
                  onClick={() => setDialogoUnirse({})}
                  title="Unirme a otra clínica con un código"
                  aria-label="Unirme a otra clínica con un código"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-surface hover:text-ink"
                >
                  <UnirseIcon />
                </button>
                <button
                  onClick={() => setMostrarSelectorTema(true)}
                  title="Apariencia: Claro, Oscuro o Sistema"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink/60 transition-colors hover:bg-surface hover:text-ink"
                >
                  <span suppressHydrationWarning>{isLight ? <SunIcon /> : <MoonIcon />}</span>
                </button>

                <BuscadorPlataforma onNavigate={irAPagina} />

                <IdentidadYFecha administrador={tituloYNombre(clinicInfo?.administradorTitulo, clinicInfo?.administradorNombre)} lugar={lugarEncabezado} />
                <span className="hidden shrink-0 truncate text-sm text-ink/50 sm:inline lg:hidden min-[1600px]:inline">{userEmail}</span>
                {/* En pantallas medianas (1024–1399 px) no cabe el texto de la sesión; queda el círculo con la inicial y los datos al pasar el cursor. */}
                <span
                  title={[tituloYNombre(clinicInfo?.administradorTitulo, clinicInfo?.administradorNombre), userEmail].filter(Boolean).join(" · ")}
                  aria-label={`Sesión iniciada como ${userEmail}`}
                  className="hidden h-9 w-9 shrink-0 select-none items-center justify-center rounded-full border border-accent/40 bg-accent/10 text-sm font-semibold uppercase text-accent lg:flex min-[1400px]:hidden"
                >
                  {(clinicInfo?.administradorNombre || userEmail || "").match(/\p{L}/u)?.[0] ?? "?"}
                </span>
                {membresiasDisponibles.length > 1 && (
                  <button
                    onClick={() => setMostrarSelectorClinica(true)}
                    title="Cambiar de clínica"
                    className="shrink-0 rounded-lg border border-edge/10 bg-surface px-2.5 py-1.5 text-xs text-ink/70 transition-colors hover:text-ink sm:px-3"
                  >
                    Cambiar de clínica
                  </button>
                )}
                <button
                  onClick={() => setMostrarCompartir(true)}
                  title="Compartir MO por WhatsApp, redes sociales o enlace"
                  className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/20 sm:px-3 xl:flex"
                >
                  <CompartirIcon />
                  Compartir MO
                </button>
                <button
                  onClick={onLogout}
                  className="shrink-0 rounded-lg border border-edge/10 bg-surface px-2.5 py-1.5 text-xs text-ink/70 transition-colors hover:text-ink sm:px-3"
                >
                  Cerrar sesión
                </button>
              </div>
            ))}
          </div>
          {necesitaCarrusel && (
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-app to-transparent sm:w-10" />
          )}
        </header>

        <div className={`px-3 py-6 sm:px-6 sm:py-8 ${ladoNav === "izquierda" ? "lg:pl-28" : "lg:pr-28"}`}>
          {!MO_ES_GRATIS && !esAdmin && !tieneCortesia(clinicInfo) && miRol === "admin" && suscripcion.planActivo === "prueba" && activePage !== "planes" && anioGratisVigente(clinicInfo) && (
            <div
              className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm print:hidden ${
                (diasRestantesAnioGratis(clinicInfo) ?? 0) <= 30 ? "border-warning/40 bg-warning/10 text-warning" : "border-success/30 bg-success/10 text-ink/80"
              }`}
            >
              <span>
                🎁 Año gratis: te {diasRestantesAnioGratis(clinicInfo) === 1 ? "queda" : "quedan"}{" "}
                <strong>{Math.max(0, diasRestantesAnioGratis(clinicInfo) ?? 0)}</strong>{" "}
                {diasRestantesAnioGratis(clinicInfo) === 1 ? "día" : "días"} sin pagar.{" "}
                {(diasRestantesAnioGratis(clinicInfo) ?? 0) > 30 ? `Invita a un colega y ganan ${REFERIDOS.diasParaQuienInvita} días más cada uno.` : "Elige tu plan para no perder el acceso."}
              </span>
              <button
                onClick={() => ((diasRestantesAnioGratis(clinicInfo) ?? 0) > 30 ? setMostrarCompartir(true) : irAPagina("planes"))}
                className="rounded-lg border border-accent/50 bg-accent/15 px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/25"
              >
                {(diasRestantesAnioGratis(clinicInfo) ?? 0) > 30 ? "Invitar colegas" : "Ver planes"}
              </button>
            </div>
          )}
          {!MO_ES_GRATIS && !esAdmin && !tieneAccesoSinPagar(clinicInfo) && miRol === "admin" && suscripcion.planActivo === "prueba" && activePage !== "planes" && (
            <div
              className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm print:hidden ${
                diasRestantesDePrueba(suscripcion.pruebaIniciadaEl, INICIO_DEL_COBRO) <= 3 ? "border-warning/40 bg-warning/10 text-warning" : "border-accent/30 bg-accent/10 text-ink/80"
              }`}
            >
              <span>
                Prueba gratuita: te {diasRestantesDePrueba(suscripcion.pruebaIniciadaEl, INICIO_DEL_COBRO) === 1 ? "queda" : "quedan"}{" "}
                <strong>{Math.max(0, diasRestantesDePrueba(suscripcion.pruebaIniciadaEl, INICIO_DEL_COBRO))}</strong>{" "}
                {diasRestantesDePrueba(suscripcion.pruebaIniciadaEl, INICIO_DEL_COBRO) === 1 ? "día" : "días"} para elegir un plan.
              </span>
              <button onClick={() => irAPagina("planes")} className="rounded-lg border border-accent/50 bg-accent/15 px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/25">
                Ver planes
              </button>
            </div>
          )}
          <div className="mb-6 flex items-center gap-3 print:hidden">
            {esPaginaDeSubmenu && (
              <button
                onClick={volverAPaginaAnterior}
                aria-label={`Volver a ${etiquetaDePagina(destinoDeRegreso)}`}
                title={`Volver a ${etiquetaDePagina(destinoDeRegreso)}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-edge/15 text-ink/70 transition-colors hover:border-accent/40 hover:text-accent"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path d="M19 12H5m0 0 6-6m-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            <h1 className="text-2xl font-semibold">{activePage === "inicio" ? "Dashboard Principal" : activeLabel}</h1>
          </div>
          {!paginaPermitida && (
            <div className="rounded-2xl border border-edge/10 bg-surface p-10 text-center text-sm text-ink/50">
              Esta sección no está disponible para tu rol ({miRol ? etiquetaRolClinica[miRol] : ""}). Si la necesitas, pídesela al administrador.
            </div>
          )}
          {paginaPermitida && (
            <>
          {activePage === "inicio" && <Inicio />}
          {activePage === "panel-admin" && <PanelAdministrador />}
          {activePage === "mo-conecta" && <MoConecta key={claveConecta} />}
          {activePage === "pacientes" && <Pacientes />}
          {activePage === "agenda" && <Agenda />}
          {activePage === "recetas" && <Recetas />}
          {activePage === "administracion-perfil" && <PerfilDoctor />}
          {activePage === "administracion-colaboradores" && <Colaboradores />}
          {activePage === "administracion-respaldo" && <RespaldoClinica />}
          {activePage === "administracion-metas" && <Metas />}
          {activePage === "administracion-presupuesto-gastos" && <PresupuestoGastos />}
          {activePage === "administracion-formatos-whatsapp" && <FormatosWhatsApp />}
          {activePage === "administracion-contrato-ortodoncia" && <AdministracionContratoOrtodoncia />}
          {activePage === "administracion-consentimientos" && <AdministracionConsentimientos />}
          {activePage === "membresias" && <Membresias />}
          {activePage === "cashback" && <Cashback />}
          {activePage === "facturacion" && <Facturacion />}
          {activePage === "asistencia" && <Asistencia />}
          {activePage === "administracion-procedimientos" && <Procedimientos />}
          {activePage === "administracion-historial-clinico" && <HistorialClinicoAdmin />}
          {activePage === "administracion-medicamentos" && <Medicamentos />}
          {activePage === "planes" && <Planes />}
          {activePage === "documentos" && <Documentos />}
          {activePage === "gastos" && <Gastos />}
          {activePage === "regulacion-sanitaria" && <RegulacionSanitaria />}
          {activePage === "rpbi" && <Rpbi />}
          {activePage === "mantenimiento-equipos" && <MantenimientoEquipos />}
          {activePage === "inventario" && <Inventario />}
          {activePage === "contabilidad" && <Contabilidad />}
          {activePage === "educacion" && <Educacion esAdmin={esAdmin} />}
          {activePage === "deposito-dental" && <DepositoDental />}
          {activePage === "centro-radiodiagnostico" && <CentroRadiodiagnostico />}
          {activePage === "laboratorio-dental" && <LaboratorioDental />}
          {activePage === "contrasena" && <Contrasena />}
          {activePage === "reportes-bitacora-citas" && <BitacoraCitas />}
          {activePage === "reportes-procedimientos" && <ReporteProcedimientos />}
          {activePage === "administracion-medicos-pacientes" && <MedicosPacientes />}
          {activePage === "administracion-borrar-citas" && <BorrarCitas />}
          {activePage === "administracion-papelera" && <Papelera />}
          {activePage === "reportes-clasificacion" && <Clasificacion />}
          {activePage === "reportes-recordatorios" && <Recordatorios />}
          {activePage === "administracion-consultorio" && <Consultorio />}
          {activePage === "administracion-marketing" && <Marketing />}
          {activePage === "administracion-comisiones" && <Comisiones />}
          {activePage === "reportes-aviso-privacidad" && <AvisoPrivacidad />}
          {activePage === "reportes-aseguradoras" && <Aseguradoras />}
          {activePage === "reportes-seguimiento-asistencia" && <SeguimientoAsistencia />}
          {activePage === "reportes-pagos" && <ReportePagos />}
          {activePage === "reportes-devoluciones" && <ReporteDevoluciones />}
          {activePage === "reportes-corte-diario" && <ReporteCorteDiario />}
          {activePage === "reportes-corte-caja" && <ReporteCorteCaja />}
          {activePage === "reportes-porcentajes" && <ReportePorcentajes />}
          {activePage === "reportes-evaluacion-semanal" && <ReporteEvaluacionSemanal />}
          {activePage === "reportes-cierre-del-dia" && <ReporteCierreDelDia />}
          {activePage === "reportes-graficas" && <ReporteGraficas />}
          {activePage === "reportes-cp" && <ReporteCP />}
          {activePage === "reportes-saldos-pendientes" && <ReporteSaldosPendientes />}
          {activePage === "reportes-presupuestos" && <ReportePresupuestos />}
          {activePage === "reportes-ots" && <ReporteOts />}
          {activePage === "reportes-domiciliacion" && <ReporteDomiciliacion />}
          {activePage === "administracion-catalogos" && <Catalogos />}
          {activePage === "reportes-encuestas" && <ReporteEncuestas />}
          {!paginasConstruidas.has(activePage) && <ProximamenteStub label={activeLabel} />}
            </>
          )}
        </div>
      </main>

      <BottomNav
        active={activePage}
        onNavigate={irAPagina}
        fanAbierto={fanAbierto}
        onFanAbiertoChange={setFanAbierto}
        insignias={{ "mo-conecta": porAtenderConecta }}
        lado={ladoNav}
        rol={miRol}
      />

      {showRegistrarPago && (
        <GlobalAgregarPago onClose={() => setShowRegistrarPago(false)} />
      )}
      {showNuevoPaciente && (
        <GlobalNuevoPaciente onClose={() => setShowNuevoPaciente(false)} />
      )}
      {mostrarAvisos && <PanelAvisos onClose={() => setMostrarAvisos(false)} alAbrirInterconsulta={abrirInterconsulta} />}
      {mostrarSugerencia && <SugerenciaModal onClose={() => setMostrarSugerencia(false)} />}
      {mostrarCompartir && <CompartirMoModal onClose={() => setMostrarCompartir(false)} />}
      {mostrarSelectorTema && (
        <SelectorTemaModal
          preferencia={temaPreferencia}
          onSeleccionar={setTemaPreferencia}
          onClose={() => setMostrarSelectorTema(false)}
        />
      )}
      {mostrarSelectorClinica && (
        <SelectorClinica
          clinicas={membresiasDisponibles}
          onSeleccionar={(clinicId) => {
            // Recarga completa a propósito: el resto del dashboard puede
            // tener estado local (página activa, diálogos abiertos, un
            // paciente en el Expediente) que solo tiene sentido en la
            // clínica anterior — un remount limpio es la forma segura de
            // no arrastrar nada de eso a la clínica nueva. seleccionarClinica
            // ya guardó la elección en localStorage, así que la recarga la
            // vuelve a aplicar sola, sin preguntar de nuevo.
            seleccionarClinica(clinicId);
            window.location.reload();
          }}
          onCancelar={() => setMostrarSelectorClinica(false)}
        />
      )}

      {dialogoUnirse && (
        <UnirseAClinicaDialog
          codigoInicial={dialogoUnirse.codigo}
          onCerrar={() => setDialogoUnirse(null)}
        />
      )}

      <AsistenteFlotante activePage={activePage} activeLabel={activeLabel} oculto={fanAbierto} lado={ladoNav} />
    </div>
    </PrivacidadProvider>
  );
}

const sincronizacionesDeCorreoEnVuelo = new Set<string>();

export default function Dashboard({
  uid,
  userEmail,
  onLogout,
}: {
  uid: string;
  userEmail: string;
  onLogout: () => void;
}) {
  const [activePage, setActivePage] = useState("inicio");
  const [showRegistrarPago, setShowRegistrarPago] = useState(false);
  const [showNuevoPaciente, setShowNuevoPaciente] = useState(false);
  const [avisoListo, setAvisoListo] = useState(false);
  const esAdmin = uid === process.env.NEXT_PUBLIC_ADMIN_UID;

  // Si el correo de la cuenta cambió (lo confirmó el usuario, o lo cambió
  // soporte), pone al día las copias que MO guarda: equipo de la clínica y
  // correo de contacto. Solo corre cuando el correo es distinto al de la última
  // vez en este navegador; el servidor toma el correo del token, no de aquí.
  useEffect(() => {
    if (!userEmail) return;
    const clave = `mo:correoSincronizado:${uid}`;
    try {
      if (localStorage.getItem(clave) === userEmail) return;
    } catch {
      return;
    }
    // El modo estricto de React (y los remontajes) corren este efecto más de una
    // vez seguida; con una sola petición en vuelo por cuenta y correo basta.
    const enVuelo = `${uid}|${userEmail}`;
    if (sincronizacionesDeCorreoEnVuelo.has(enVuelo)) return;
    sincronizacionesDeCorreoEnVuelo.add(enVuelo);
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch("/api/cuenta/sincronizar-correo", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) localStorage.setItem(clave, userEmail);
      } catch {
        // Sin red o sin localStorage: se reintenta en el siguiente inicio de sesión.
      } finally {
        sincronizacionesDeCorreoEnVuelo.delete(enVuelo);
      }
    })();
  }, [uid, userEmail]);

  function irDesdeTutorial(destino: DestinoTutorial) {
    if (destino.tipo === "pagina") setActivePage(destino.pagina);
    else if (destino.tipo === "guia-primer-paciente") window.dispatchEvent(new Event(EVENTO_INICIAR_GUIA));
    else setShowRegistrarPago(true);
  }

  return (
    <PatientDataProvider uid={uid} userEmail={userEmail} onIrAPagina={setActivePage} onLogout={onLogout}>
      <MoConectaProvider uid={uid}>
        <IndicadorSinConexion />
        <GestorAnioGratis />
        <AvisoConfidencialidad onListo={() => setAvisoListo(true)} />
        <TutorialInicio uid={uid} avisoListo={avisoListo} onIr={irDesdeTutorial} />
        <GuiaPrimerPaciente uid={uid} avisoListo={avisoListo} paginaActiva={activePage} />
        <InvitePrompt />
        <DashboardBody
          activePage={activePage}
          setActivePage={setActivePage}
          showRegistrarPago={showRegistrarPago}
          setShowRegistrarPago={setShowRegistrarPago}
          showNuevoPaciente={showNuevoPaciente}
          setShowNuevoPaciente={setShowNuevoPaciente}
          userEmail={userEmail}
          onLogout={onLogout}
          esAdmin={esAdmin}
        />
      </MoConectaProvider>
    </PatientDataProvider>
  );
}
