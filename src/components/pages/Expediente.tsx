"use client";

import MarcaPendiente from "@/components/MarcaPendiente";
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { describirHorarioPreferente, proximasPropuestasDeCita, type HorarioPreferente } from "@/lib/horarioPreferente";
import EstrellasPaciente from "@/components/EstrellasPaciente";
import NuevoPresupuesto from "./NuevoPresupuesto";
import PropuestaDesdeOdontograma from "./PropuestaDesdeOdontograma";
import ExpedienteCompartiendoAviso from "./ExpedienteCompartiendoAviso";
import PresupuestoImpreso from "./PresupuestoImpreso";
import PresupuestoTotalImpreso from "./PresupuestoTotalImpreso";
import NuevaComparativaRehabilitacion from "./NuevaComparativaRehabilitacion";
import ComparativaImpresa from "./ComparativaImpresa";
import DatosPaciente from "./DatosPaciente";
import FlujoFormatos from "./FlujoFormatos";
import HistoriaClinica from "./HistoriaClinica";
import ListadoCitas from "./ListadoCitas";
import Fotografias from "./Fotografias";
import Pagos from "./Pagos";
import ConsentimientoInformado from "./ConsentimientoInformado";
import ContratoOrtodoncia from "./ContratoOrtodoncia";
import Laboratorios from "./Laboratorios";
import NotasEvolucionTab from "@/components/notasEvolucion/NotasEvolucionTab";
import InterconsultasPaciente from "./InterconsultasPaciente";
import MembresiaTab from "./MembresiaTab";
import CashbackPaciente from "./CashbackPaciente";
import { usePatientData } from "@/context/PatientDataContext";
import { useMoConecta } from "@/context/MoConectaContext";
import { generarPresupuestoPdf } from "@/lib/generarPresupuestoPdf";
import { generarPresupuestoTotalPdf } from "@/lib/generarPresupuestoTotalPdf";
import { abrirVentanaPreviaWhatsapp, enviarPdfPorWhatsapp } from "@/lib/enviarPdfWhatsapp";
import { generarExpedientePdf } from "@/lib/generarExpedientePdf";
import { descargarBlob } from "@/lib/pdfDocumento";
import { formatFechaLarga, renderPlantilla } from "@/lib/formatosWhatsapp";
import { urlWhatsApp } from "@/lib/avisoWhatsApp";
import AbrirWhatsAppPrompt from "@/components/AbrirWhatsAppPrompt";
import AvisoNoCabeEnHoja from "@/components/AvisoNoCabeEnHoja";
import { slugify } from "@/lib/textoNombre";
import AceptacionPropuestaPanel from "./AceptacionPropuestaPanel";
import { aceptarPropuesta, calcularCuenta, marcarAvance, resumenDeFolio } from "@/lib/cuentaPaciente";
import GlobalAgregarPago from "@/components/GlobalAgregarPago";
import MenuDesplegable, { type OpcionMenu } from "@/components/MenuDesplegable";
import {
  avanceClinicoLabel,
  avanceClinicoOptions,
  computeTratamientosPendientes,
  formatCurrency,
  formatEdad,
  formatFechaCita,
  formatNombreConEdad,
  identidadDoctorDe,
  presupuestoEstadoOptions,
  type CitaAgenda,
  type AvanceClinico,
  type EstadoPresupuesto,
  type Patient,
  type SavedBudget,
  type Pago,
  type LineItem,
} from "@/lib/patientData";
import { direccionConTelefono, telefonoConsultorioDe } from "@/lib/telefonoConsultorio";
import { textoMotivoNoAsistencia } from "@/lib/noAsistencia";
import { textoAutoriaPresupuesto } from "@/lib/autoriaRegistros";
import {
  condicionesSistemicasPositivas,
  esNegacionAlergia,
  respuestasVacias,
  valorOdontogramaComoDiagnosticos,
  type PresupuestoPrefillItem,
  type RespuestaValor,
} from "@/lib/historiaClinica";
import { timeToMinutes, toISODate, getMonday, addDays } from "@/lib/agendaHelpers";
import { fechaISODeReceta, textoHace, ultimaConsultaDe } from "@/lib/ultimaConsulta";
import { mensajeRecordatorioSemestral, ultimaPrevencionDe } from "@/lib/ultimaPrevencion";
import { estaVencido, renovarVigencia } from "@/lib/presupuestoVigencia";
import { generarComparativaPdf } from "@/lib/generarComparativaPdf";
import type { ComparativaRehabilitacion } from "@/lib/comparativaRehabilitacion";

function fechaLargaHoy() {
  const texto = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const estadoPresupuestoLabel: Record<EstadoPresupuesto, string> = {
  pendiente: "Pendiente",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
  expirado: "Expirado",
  no_elegida: "Alternativa no elegida",
};

const estadoPresupuestoColor: Record<EstadoPresupuesto, string> = {
  pendiente: "bg-ink/10 text-ink/60",
  aceptado: "bg-success/10 text-success",
  rechazado: "bg-danger/10 text-danger",
  expirado: "bg-warning/10 text-warning",
  no_elegida: "bg-ink/10 text-ink/50",
};

const expedienteTabs = [
  "Datos del Paciente",
  "Flujo de Formatos",
  "Consentimientos Informados",
  "Historia Clínica",
  "Plan de Tratamiento y Presupuesto",
  "Pagos",
  "Membresía",
  "Recompensas",
  "Fotografías",
  "Laboratorios",
  "Listado de Citas",
  "Notas de Evolución y Seguimiento",
  "MO Conecta",
] as const;

type ExpedienteTab = (typeof expedienteTabs)[number];

/** Pestañas clínicas: se esconden a quien el administrador le quitó lo clínico. El especialista externo solo ve las
 * clínicas de sus casos (las reglas de Firestore y Storage lo aplican de verdad; esto evita pantallas vacías). */
const PESTANAS_CLINICAS: readonly ExpedienteTab[] = ["Historia Clínica", "Fotografías", "Notas de Evolución y Seguimiento"];
const PESTANAS_DEL_ESPECIALISTA: readonly ExpedienteTab[] = ["Datos del Paciente", ...PESTANAS_CLINICAS];
function pestanaPermitida(tab: ExpedienteTab, rol: string | null | undefined, permisoClinico: boolean): boolean {
  if (rol === "especialista") return PESTANAS_DEL_ESPECIALISTA.includes(tab);
  if (!permisoClinico) return !PESTANAS_CLINICAS.includes(tab);
  return true;
}


function buildResumenExpediente(
  patient: Patient,
  edad: number | null,
  formatDate: (date: string) => string,
  presupuestos: SavedBudget[],
  pagos: Pago[],
  citasFuturas: CitaAgenda[],
  puedeVerFinanzas: boolean
) {
  const tratamientosPendientes = computeTratamientosPendientes(presupuestos, pagos);
  const lineas = [
    `Resumen de expediente — ${patient.name}`,
    edad !== null ? `Edad: ${edad} años` : "",
    patient.birthDate ? `Fecha de nacimiento: ${formatDate(patient.birthDate)}` : "",
    "",
  ];

  if (citasFuturas.length > 0) {
    lineas.push("Próximas citas:");
    citasFuturas.forEach((c) =>
      lineas.push(
        `- ${formatFechaCita(c.fecha)} ${c.horaInicio}${c.tratamientos?.length ? ` · ${c.tratamientos.join(", ")}` : ""}`
      )
    );
    lineas.push("");
  }

  if (puedeVerFinanzas) {
    if (tratamientosPendientes.length > 0) {
      lineas.push("Tratamientos pendientes de pago:");
      tratamientosPendientes.forEach((t) => lineas.push(`- ${t.label}: ${formatCurrency(t.pendiente)}`));
      lineas.push("");
    }
    if (presupuestos.length > 0) {
      lineas.push(`Presupuestos registrados: ${presupuestos.length}`);
    }
    if (pagos.length > 0) {
      const totalPagado = pagos.reduce((sum, p) => sum + p.total, 0);
      lineas.push(`Total pagado a la fecha: ${formatCurrency(totalPagado)}`);
    }
  }
  lineas.push("", "Este resumen es informativo. Para dudas, contáctanos.");

  return lineas.filter((l, i) => l !== "" || lineas[i - 1] !== "").join("\n");
}

function PrinterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path
        d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M6 14h12v7H6v-7Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path
        d="M3 21l1.4-4.2A8.5 8.5 0 1 1 8.3 20.5L3 21ZM8.5 8.3c.2-.5.4-.5.6-.5h.5c.2 0 .4 0 .5.3.2.4.6 1.4.7 1.5.1.1.1.3 0 .4-.1.2-.2.3-.3.4-.2.2-.3.3-.1.6.7 1.1 1.4 1.7 2.5 2.3.2.1.3.1.4-.1.2-.2.5-.6.7-.8.1-.2.3-.2.5-.1.5.2 1.3.6 1.5.7.2.1.3.1.4.3.1.2.1.9-.2 1.4-.3.5-1.1.9-1.6 1-.5 0-1.1.1-3.4-.9-2.4-1.1-3.9-3.5-4.1-3.7-.1-.2-1-1.3-1-2.5s.6-1.7.8-2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Un botón de pestaña — se renderiza dos veces cuando el carrusel
 * perpetuo está activo (ver ExpedienteView más abajo), así que vive aparte
 * en vez de repetir el JSX inline. La copia duplicada (visual, para el
 * lazo continuo) se marca `tabIndex={-1}` para que teclado/lector de
 * pantalla nunca la encuentren — solo la primera copia es "la pestaña
 * real" para navegación asistida. */
function TabButton({
  tab,
  activo,
  onClick,
  tabIndex,
}: {
  tab: string;
  activo: boolean;
  onClick: () => void;
  tabIndex?: number;
}) {
  return (
    <button
      onClick={onClick}
      tabIndex={tabIndex}
      aria-hidden={tabIndex === -1 ? true : undefined}
      className={`shrink-0 select-none whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
        activo
          ? "border-accent/70 bg-accent/15 text-accent"
          : "border-accent/25 text-ink/40 hover:border-accent/50 hover:bg-surface hover:text-ink/70"
      }`}
      style={
        activo
          ? {
              textShadow: "0 0 8px rgba(251,146,60,0.4)",
              boxShadow: "0 0 10px -2px rgb(var(--accent-rgb) / 0.55)",
            }
          : { boxShadow: "0 0 6px -2px rgb(var(--accent-rgb) / 0.3)" }
      }
    >
      {tab}
    </button>
  );
}

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      <path
        d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6h14ZM10 11v6M14 11v6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PresupuestosTab({
  patient,
  presupuestos,
  setPresupuestos,
  planTratamientoSugerido,
  prefillPresupuesto,
  onConsumirPrefillPresupuesto,
  onCargarPrefill,
  onVerRecibos,
}: {
  patient: Patient;
  presupuestos: SavedBudget[];
  setPresupuestos: Dispatch<SetStateAction<SavedBudget[]>>;
  planTratamientoSugerido: string;
  prefillPresupuesto: PresupuestoPrefillItem[] | null;
  onConsumirPrefillPresupuesto: () => void;
  /** Abre Nuevo Presupuesto con estos renglones ya cargados (ver PropuestaDesdeOdontograma). */
  onCargarPrefill: (items: PresupuestoPrefillItem[]) => void;
  /** Lleva a la pestaña Pagos (recibos del paciente). */
  onVerRecibos: () => void;
}) {
  const {
    perfilDoctor,
    recursos,
    clinicInfo: infoConsultorio,
    historiaClinicaPorPaciente,
    setRespuestasHistoriaClinica,
    comparativasPorPaciente,
    setComparativasPaciente,
    vincularPresupuestoAPlan,
    nombresDeDispositivos,
    pagosPorPaciente: pagosDeTodos,
    devolucionesPorPaciente: devolucionesDeTodos,
    userEmail,
  } = usePatientData();
  const [view, setView] = useState<"list" | "form" | "comparativa">("list");
  /** Presupuesto cuyo panel de "qué autorizó el paciente" está abierto. */
  const [aceptandoId, setAceptandoId] = useState<string | null>(null);
  /** Folio desde el que se está registrando un abono (reutiliza el formulario de Pagos). */
  const [abonandoId, setAbonandoId] = useState<string | null>(null);
  const [editingBudget, setEditingBudget] = useState<SavedBudget | null>(null);
  const [editingComparativa, setEditingComparativa] = useState<ComparativaRehabilitacion | null>(null);
  const [printComparativa, setPrintComparativa] = useState<ComparativaRehabilitacion | null>(null);
  const [enviandoComparativaId, setEnviandoComparativaId] = useState<string | null>(null);
  const [comparativaAEliminar, setComparativaAEliminar] = useState<ComparativaRehabilitacion | null>(null);
  /** Cuando enviar por WhatsApp (presupuesto, presupuesto completo o
   * comparativa) descarga el PDF pero no puede abrir WhatsApp solo — ver
   * ResultadoEnvioWhatsapp en enviarPdfWhatsapp.ts. */
  const [waUrlPendiente, setWaUrlPendiente] = useState<string | null>(null);
  const comparativas = comparativasPorPaciente[patient.id] ?? [];
  // Decisión, avance y cargo de cada renglón se CALCULAN (cuentaPaciente.ts); aquí solo se muestran.
  const cuenta = calcularCuenta(presupuestos, pagosDeTodos[patient.id] ?? [], devolucionesDeTodos[patient.id] ?? []);
  const renglonPorId = new Map(cuenta.renglones.map((r) => [r.item.id, r]));
  const hoyISO = toISODate(new Date());

  /** Las propuestas de una misma comparativa son alternativas excluyentes: se marcan con un grupo en común para
   * que el saldo no las sume y, al aceptar una, las demás queden como "no elegida". */
  const marcarAlternativas = (comparativa: ComparativaRehabilitacion) => {
    const ids = new Set(comparativa.opciones.map((o) => o.presupuestoId));
    const grupo = `alt-${comparativa.id}`;
    setPresupuestos((prev) =>
      prev.map((p) => {
        if (ids.has(p.id)) return p.grupoAlternativas === grupo ? p : { ...p, grupoAlternativas: grupo };
        if (p.grupoAlternativas === grupo) {
          const { grupoAlternativas: _quitado, ...resto } = p;
          return resto;
        }
        return p;
      })
    );
  };
  const desmarcarAlternativas = (comparativa: ComparativaRehabilitacion) => {
    const grupo = `alt-${comparativa.id}`;
    setPresupuestos((prev) =>
      prev.map((p) => {
        if (p.grupoAlternativas !== grupo) return p;
        const { grupoAlternativas: _quitado, ...resto } = p;
        return resto;
      })
    );
  };

  useEffect(() => {
    if (printComparativa) window.print();
  }, [printComparativa]);

  const enviarComparativaGuardada = async (comparativa: ComparativaRehabilitacion) => {
    if (enviandoComparativaId) return;
    const ventanaWhatsApp = abrirVentanaPreviaWhatsapp();
    const nombreArchivo = `Comparativa_${slugify(patient.name)}_${slugify(fechaLargaHoy())}.pdf`;
    const caption = `Comparativa de rehabilitación — ${patient.name} · ${comparativa.titulo}`;

    setEnviandoComparativaId(comparativa.id);
    try {
      const blob = await generarComparativaPdf({
        comparativa,
        presupuestos,
        fechaLarga: fechaLargaHoy(),
        pacienteNombre: patient.name,
        perfilDoctor,
        telefonoConsultorio: telefonoConsultorioDe(null, recursos, infoConsultorio?.telefono),
      });
      const resultado = await enviarPdfPorWhatsapp({ blob, nombreArchivo, telefono: patient.phone, caption, ventanaPrevia: ventanaWhatsApp });
      if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
    } catch (err) {
      console.error("No se pudo generar el PDF de la comparativa", err);
      ventanaWhatsApp?.close();
      alert("No se pudo generar el PDF de la comparativa. Intenta de nuevo.");
    } finally {
      setEnviandoComparativaId(null);
    }
  };

  // Un prefill (viene de "Agregar a presupuesto" en Historia Clínica) abre
  // el formulario de Nuevo Presupuesto de inmediato, ya con esos renglones.
  useEffect(() => {
    if (prefillPresupuesto && prefillPresupuesto.length > 0) {
      setEditingBudget(null);
      setView("form");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillPresupuesto]);
  const [printTarget, setPrintTarget] = useState<SavedBudget | null>(null);
  const [printAll, setPrintAll] = useState(false);
  const [vistaPreviaCompleto, setVistaPreviaCompleto] = useState(false);
  /** Vista previa de un solo folio (menú «Ver presupuesto» de cada folio). */
  const [vistaPreviaFolio, setVistaPreviaFolio] = useState<SavedBudget | null>(null);
  const [enviandoWhatsAppId, setEnviandoWhatsAppId] = useState<string | null>(null);
  const [enviandoCompleto, setEnviandoCompleto] = useState(false);
  const [presupuestoAEliminar, setPresupuestoAEliminar] = useState<SavedBudget | null>(null);
  /** Vacío = incluir TODOS los folios en "presupuesto completo" (imprimir o
   * enviar) — al marcar uno o más folios puntuales, el completo se arma
   * solo con esos, para poder entregar/enviar nada más lo que aplica (ej.
   * solo los de una fase o los ya aceptados). */
  const [foliosSeleccionados, setFoliosSeleccionados] = useState<Set<string>>(new Set());
  const toggleFolioSeleccionado = (id: string) => {
    setFoliosSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const presupuestosParaCompleto =
    foliosSeleccionados.size > 0 ? presupuestos.filter((p) => foliosSeleccionados.has(p.id)) : presupuestos;

  useEffect(() => {
    if (printTarget) {
      window.print();
    }
  }, [printTarget]);

  useEffect(() => {
    if (printAll) {
      window.print();
    }
  }, [printAll]);

  const enviarPresupuestoGuardado = async (budget: SavedBudget) => {
    if (enviandoWhatsAppId) return;
    const ventanaWhatsApp = abrirVentanaPreviaWhatsapp();
    const nombreArchivo = `Presupuesto_${slugify(patient.name)}_${slugify(budget.fecha)}.pdf`;
    const caption = `Plan de tratamiento — ${patient.name} · Folio ${budget.folio} · Total ${formatCurrency(budget.total)}`;

    setEnviandoWhatsAppId(budget.id);
    try {
      const blob = await generarPresupuestoPdf({
        folio: budget.folio,
        fechaLarga: fechaLargaHoy(),
        medico: budget.medico,
        pacienteNombre: patient.name,
        pacienteCorreo: patient.email ?? "",
        pacienteTelefono: patient.phone,
        diagnostico: budget.diagnostico,
        items: budget.items,
        total: budget.total,
        identidadDoctor: identidadDoctorDe(budget.medico, recursos),
        perfilDoctor,
        telefonoConsultorio: telefonoConsultorioDe(budget.medico, recursos, infoConsultorio?.telefono),
      });
      const resultado = await enviarPdfPorWhatsapp({
        blob,
        nombreArchivo,
        telefono: patient.phone,
        caption,
        ventanaPrevia: ventanaWhatsApp,
      });
      if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
    } catch (err) {
      console.error("No se pudo generar el PDF del presupuesto", err);
      ventanaWhatsApp?.close();
      alert("No se pudo generar el PDF del presupuesto. Intenta de nuevo.");
    } finally {
      setEnviandoWhatsAppId(null);
    }
  };

  const enviarPresupuestoCompleto = async () => {
    if (enviandoCompleto || presupuestosParaCompleto.length === 0) return;
    const ventanaWhatsApp = abrirVentanaPreviaWhatsapp();
    const nombreArchivo = `Presupuesto_completo_${slugify(patient.name)}_${slugify(fechaLargaHoy())}.pdf`;
    const granTotal = presupuestosParaCompleto.reduce((sum, p) => sum + p.total, 0);
    const caption = `Plan de tratamiento completo — ${patient.name} · ${presupuestosParaCompleto.length} folio(s) · Total ${formatCurrency(granTotal)}`;

    setEnviandoCompleto(true);
    try {
      const blob = await generarPresupuestoTotalPdf({
        presupuestos: presupuestosParaCompleto,
        fechaLarga: fechaLargaHoy(),
        pacienteNombre: patient.name,
        pacienteCorreo: patient.email ?? "",
        pacienteTelefono: patient.phone,
        perfilDoctor,
        telefonoConsultorio: telefonoConsultorioDe(null, recursos, infoConsultorio?.telefono),
      });
      const resultado = await enviarPdfPorWhatsapp({
        blob,
        nombreArchivo,
        telefono: patient.phone,
        caption,
        ventanaPrevia: ventanaWhatsApp,
      });
      if (resultado.requiereAbrirManualmente) setWaUrlPendiente(resultado.waUrl);
    } catch (err) {
      console.error("No se pudo generar el PDF del presupuesto completo", err);
      ventanaWhatsApp?.close();
      alert("No se pudo generar el PDF del presupuesto completo. Intenta de nuevo.");
    } finally {
      setEnviandoCompleto(false);
    }
  };

  if (view === "form") {
    // Marca en Historia Clínica los diagnósticos de origen con el folio del
    // presupuesto recién creado — "Ya en presupuesto #XXXX" (compatibilidad
    // visual del badge existente). Nunca reescribe el diagnóstico/
    // tratamiento en sí, solo el vínculo. La fuente de verdad para
    // cotizaciones NUEVAS ya no es este campo — es
    // PlanTratamientoItem.presupuestosVinculados, agregado abajo vía
    // vincularPresupuestoAPlan (arrayUnion, nunca sobrescribe cotizaciones
    // previas del mismo plan).
    const estamparDiagnosticosLigados = (nuevoId: string, budgetItems: LineItem[]) => {
      const itemsConOrigen = budgetItems.filter((it) => it.origenClinico);
      if (itemsConOrigen.length === 0) return;
      const hoyISO = toISODate(new Date());

      const actuales = historiaClinicaPorPaciente[patient.id] ?? respuestasVacias;
      const porPreguntaActualizado = { ...actuales.porPregunta };
      const idsPorPregunta = new Map<string, Set<string>>();
      for (const item of prefillPresupuesto ?? []) {
        if (!idsPorPregunta.has(item.preguntaId)) idsPorPregunta.set(item.preguntaId, new Set());
        idsPorPregunta.get(item.preguntaId)!.add(item.diagnosticoId);
      }
      for (const [preguntaId, diagnosticoIds] of idsPorPregunta) {
        const entradas = valorOdontogramaComoDiagnosticos(porPreguntaActualizado[preguntaId]);
        porPreguntaActualizado[preguntaId] = entradas.map((e) =>
          diagnosticoIds.has(e.id) ? { ...e, presupuestoId: nuevoId, fechaPresupuesto: hoyISO } : e
        ) as unknown as RespuestaValor;
      }
      setRespuestasHistoriaClinica(patient.id, {
        ...actuales,
        porPregunta: porPreguntaActualizado,
        actualizadoEn: new Date().toISOString(),
      });

      // Solo los renglones REALMENTE incluidos en el presupuesto final
      // (budgetItems, no el prefill original) generan un vínculo — si el
      // usuario borró un renglón antes de guardar, ese plan simplemente no
      // se cotiza esta vez.
      for (const item of itemsConOrigen) {
        vincularPresupuestoAPlan(patient.id, item.origenClinico!.planTratamientoItemId, {
          presupuestoId: nuevoId,
          budgetItemId: item.id,
          fecha: hoyISO,
          prioridad: item.origenClinico!.prioridad,
        });
      }
    };

    return (
      <NuevoPresupuesto
        patient={patient}
        initialBudget={editingBudget ?? undefined}
        planTratamientoSugerido={planTratamientoSugerido}
        prefillItems={editingBudget ? undefined : prefillPresupuesto ?? undefined}
        onCancel={() => {
          onConsumirPrefillPresupuesto();
          setView("list");
        }}
        onSave={(budget) => {
          const nuevoId = editingBudget ? editingBudget.id : `${Date.now()}`;
          setPresupuestos((prev) => {
            if (editingBudget) {
              return prev.map((p) => {
                if (p.id !== editingBudget.id) return p;
                // Se conserva todo lo que no es del formulario (aceptación, alternativas, origen, quién lo creó). Si ya
                // estaba aceptado, la versión anterior queda en el historial: nada cambia en silencio.
                const cambio = p.aceptacion || p.estado === "aceptado";
                const versiones = cambio
                  ? [
                      { fecha: new Date().toISOString(), porEmail: userEmail, total: p.total, items: p.items },
                      ...(p.versiones ?? []),
                    ].slice(0, 20)
                  : p.versiones;
                return { ...p, ...budget, id: p.id, estado: p.estado, editadoManualmente: true, ...(versiones ? { versiones } : {}) };
              });
            }
            return [{ ...budget, id: nuevoId, estado: "pendiente", origen: "propuesta", editadoManualmente: true }, ...prev];
          });
          if (!editingBudget) estamparDiagnosticosLigados(nuevoId, budget.items);
          onConsumirPrefillPresupuesto();
          setEditingBudget(null);
          setView("list");
        }}
      />
    );
  }

  if (view === "comparativa") {
    return (
      <NuevaComparativaRehabilitacion
        patientId={patient.id}
        presupuestos={presupuestos}
        initial={editingComparativa ?? undefined}
        onCancel={() => {
          setEditingComparativa(null);
          setView("list");
        }}
        onSave={(comparativa) => {
          setComparativasPaciente(patient.id, (prev) => {
            if (editingComparativa) return prev.map((c) => (c.id === comparativa.id ? comparativa : c));
            return [comparativa, ...prev];
          });
          marcarAlternativas(comparativa);
          setEditingComparativa(null);
          setView("list");
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">
          Plan de Tratamiento y Presupuesto
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {presupuestos.length > 0 && (
            <>
              {presupuestos.length > 1 && (
                <>
                  <span className="text-xs text-ink/40">
                    {foliosSeleccionados.size > 0
                      ? `${presupuestosParaCompleto.length} de ${presupuestos.length} folio(s) marcados`
                      : "Marca varios folios para compartirlos juntos"}
                  </span>
                  <MenuDesplegable
                    etiqueta={foliosSeleccionados.size >= 2 ? `Compartir selección (${foliosSeleccionados.size})` : "Ver presupuesto completo"}
                    className={
                      foliosSeleccionados.size >= 2
                        ? "rounded-lg border border-accent/50 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
                        : "rounded-lg border border-edge/15 px-4 py-2 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
                    }
                    opciones={[
                      { etiqueta: "Vista previa", onClick: () => setVistaPreviaCompleto(true) },
                      { etiqueta: "Imprimir", onClick: () => setPrintAll(true) },
                      { etiqueta: enviandoCompleto ? "Generando PDF…" : "Enviar por WhatsApp", onClick: enviarPresupuestoCompleto, deshabilitada: enviandoCompleto },
                    ]}
                  />
                </>
              )}
            </>
          )}
          <button
            onClick={() => {
              setEditingComparativa(null);
              setView("comparativa");
            }}
            disabled={presupuestos.length < 2}
            title={presupuestos.length < 2 ? "Se necesitan al menos 2 presupuestos para compararlos" : undefined}
            className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-2 text-xs font-semibold text-warning transition-colors hover:bg-warning/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Comparativa de Rehabilitación
          </button>
          <button
            onClick={() => {
              setEditingBudget(null);
              setView("form");
            }}
            className="rounded-lg border border-accent/50 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
            style={{ boxShadow: "0 0 12px -2px rgb(var(--accent-rgb) / 0.5)" }}
          >
            + Nuevo Presupuesto
          </button>
        </div>
      </div>

      <PropuestaDesdeOdontograma patientId={patient.id} onCrearPresupuesto={onCargarPrefill} />

      {presupuestos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-edge/15 bg-surface p-10 text-center text-sm text-ink/40">
          No hay presupuestos registrados
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-edge/10 bg-surface print:hidden">
          <div className="grid grid-cols-[24px_64px_1fr] gap-3 border-b border-edge/10 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink/40">
            <span />
            <span>Folio</span>
            <span>Tratamiento</span>
          </div>
          <div className="divide-y divide-edge/5">
            {presupuestos.map((p) => (
              <div key={p.id} className="grid grid-cols-[24px_64px_1fr] items-start gap-3 px-4 py-4">
                <input
                  type="checkbox"
                  checked={foliosSeleccionados.has(p.id)}
                  onChange={() => toggleFolioSeleccionado(p.id)}
                  title="Incluir este folio en el presupuesto completo (imprimir/enviar)"
                  className="mt-1.5 accent-[color:var(--accent)]"
                />
                <div className="pt-1 text-sm font-medium text-ink/70">{p.folio}</div>

                <div>
                  <div className="space-y-1">
                    {p.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-ink/80">
                          {item.procedure}
                          {item.teeth.length > 0 && (
                            <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accent/80">
                              OD {[...item.teeth].sort((a, b) => a - b).join(", ")}
                            </span>
                          )}
                          {/* Característica del renglón (ej. "arcada superior" en una
                              prótesis) — en su propia píldora para no confundirse con
                              el nombre del procedimiento o con el diente marcado. */}
                          {item.note && (
                            <span className="ml-2 rounded bg-ink/10 px-1.5 py-0.5 text-xs text-ink/50">
                              {item.note}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {renglonPorId.get(item.id)?.decision === "aceptado" && (
                            <select
                              value={renglonPorId.get(item.id)?.avance ?? "por_iniciar"}
                              onChange={(e) =>
                                setPresupuestos((prev) => marcarAvance(prev, [item.id], e.target.value as AvanceClinico, hoyISO))
                              }
                              title="Avance clínico de este procedimiento. Al marcarlo Terminado se genera su cargo (si se cobra al realizar)."
                              className="rounded-full border border-edge/15 bg-field py-0.5 pl-2 pr-1 text-[10px] font-semibold uppercase tracking-wide text-ink/70 outline-none"
                            >
                              {avanceClinicoOptions.map((a) => (
                                <option key={a} value={a}>
                                  {avanceClinicoLabel[a]}
                                </option>
                              ))}
                            </select>
                          )}
                          <span className="rounded bg-inset px-2 py-0.5 text-xs text-ink/60">{formatCurrency(item.price)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-ink/40">{textoAutoriaPresupuesto(p, nombresDeDispositivos)}</p>
                  {(() => {
                    const r = resumenDeFolio(cuenta.renglones, p.id);
                    const delFolio = cuenta.renglones.filter((x) => x.presupuestoId === p.id);
                    const hayAceptado = delFolio.some((x) => x.decision === "aceptado");
                    const hayPendiente = delFolio.some((x) => x.decision === "pendiente");
                    const idsDelFolio = new Set(p.items.map((i) => i.id));
                    const recibosDelFolio = (pagosDeTodos[patient.id] ?? []).filter((pg) => pg.lineas.some((l) => l.tratamientoId && idsDelFolio.has(l.tratamientoId)));
                    // Una sola acción principal, según en qué punto va el folio.
                    const principal: "aceptar" | "abono" | "al_terminar" | "recibos" | null =
                      p.origen !== "servicio" && !hayAceptado && hayPendiente
                        ? "aceptar"
                        : r.saldoPorCobrar > 0
                          ? "abono"
                          : r.autorizadoFuturo > 0
                            ? "al_terminar"
                            : recibosDelFolio.length > 0 && r.cargosGenerados > 0
                              ? "recibos"
                              : null;
                    const cifras: { etiqueta: string; valor: number; titulo: string }[] = [
                      { etiqueta: "Cotizado", valor: r.cotizado, titulo: "Suma de lo cotizado en este folio." },
                      { etiqueta: "Autorizado", valor: r.autorizado, titulo: "Lo que el paciente autorizó y sigue vigente." },
                      { etiqueta: "Cargos generados", valor: r.cargosGenerados, titulo: "Lo autorizado que ya corresponde cobrar (realizado, o cobro desde la aceptación)." },
                      { etiqueta: "Pagado neto", valor: r.pagadoNeto, titulo: "Lo pagado a este folio menos lo devuelto." },
                      { etiqueta: "Devoluciones", valor: r.devoluciones, titulo: "Dinero devuelto que se aplicó a este folio." },
                      { etiqueta: "Saldo pendiente", valor: r.saldoPorCobrar, titulo: "Cargos generados menos lo pagado neto." },
                    ];
                    const opcionesMas: OpcionMenu[] = [
                      ...(p.origen !== "servicio" && principal !== "aceptar"
                        ? [{ etiqueta: hayAceptado ? "Ver o cambiar lo autorizado" : "Registrar aceptación", onClick: () => setAceptandoId(aceptandoId === p.id ? null : p.id) }]
                        : []),
                      ...(recibosDelFolio.length > 0 && principal !== "recibos" ? [{ etiqueta: "Ver recibos", onClick: onVerRecibos }] : []),
                      { etiqueta: "Editar", onClick: () => { setEditingBudget(p); setView("form"); } },
                      { etiqueta: "Eliminar", onClick: () => setPresupuestoAEliminar(p), peligrosa: true },
                    ];
                    const opcionesVer: OpcionMenu[] = [
                      { etiqueta: "Vista previa", onClick: () => setVistaPreviaFolio(p) },
                      { etiqueta: "Imprimir", onClick: () => setPrintTarget(p) },
                      { etiqueta: enviandoWhatsAppId === p.id ? "Generando PDF…" : "Enviar por WhatsApp", onClick: () => enviarPresupuestoGuardado(p), deshabilitada: enviandoWhatsAppId === p.id },
                    ];
                    return (
                      <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-semibold text-accent">{formatCurrency(p.total)}</span>
                          <span className="text-xs text-ink/40">{p.fecha}</span>
                          <select
                            value={p.estado ?? "pendiente"}
                            onChange={(e) => {
                              const nuevoEstado = e.target.value as EstadoPresupuesto;
                              // Aceptar abre el panel de "qué autorizó": se puede aceptar todo o solo una parte.
                              if (nuevoEstado === "aceptado") {
                                setAceptandoId(p.id);
                                return;
                              }
                              setPresupuestos((prev) => prev.map((b) => (b.id === p.id ? { ...b, estado: nuevoEstado } : b)));
                            }}
                            title="Decisión del paciente"
                            className={`rounded-full border-0 py-0.5 pl-2 pr-1 text-[10px] font-semibold uppercase tracking-wide outline-none ${estadoPresupuestoColor[p.estado ?? "pendiente"]}`}
                          >
                            {presupuestoEstadoOptions.map((estado) => {
                              // Lo ya autorizado no se "rechaza" ni "vence": solo la parte pendiente. Y "no elegida" se
                              // marca sola al aceptar la otra alternativa.
                              const bloqueado =
                                (estado === "no_elegida" && (p.estado ?? "pendiente") !== "no_elegida") ||
                                (Boolean(p.aceptacion) && estado !== "aceptado") ||
                                (p.origen === "servicio" && estado !== "aceptado");
                              return (
                                <option key={estado} value={estado} disabled={bloqueado}>
                                  {estadoPresupuestoLabel[estado]}
                                </option>
                              );
                            })}
                          </select>
                          {p.aceptacion && p.aceptacion.itemIds.length < p.items.length && (
                            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                              Aceptación parcial: {p.aceptacion.itemIds.length} de {p.items.length}
                            </span>
                          )}
                          {p.grupoAlternativas && (
                            <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-semibold text-ink/60" title="Es una de las opciones de una comparativa: el paciente elige una.">
                              Alternativa
                            </span>
                          )}
                          {p.origen === "servicio" && (
                            <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">Servicio realizado</span>
                          )}
                          {!p.aceptacion && estaVencido(p.fechaVigenciaHasta, p.estado) && (
                            <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning">
                              Vencido — verifica que los precios sigan vigentes
                              <button
                                onClick={() =>
                                  setPresupuestos((prev) =>
                                    prev.map((b) => (b.id === p.id ? { ...b, fechaVigenciaHasta: renovarVigencia(b.vigenciaDias ?? 30) } : b))
                                  )
                                }
                                className="underline decoration-warning/50 underline-offset-2 hover:decoration-warning"
                              >
                                Renovar vigencia
                              </button>
                            </span>
                          )}
                        </div>

                        <details className="group rounded-lg border border-edge/10 bg-inset text-[11px]">
                          <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-1.5">
                            <span className="text-ink/50">Por cobrar hoy</span>
                            <span className={`text-sm tabular-nums ${r.saldoPorCobrar > 0 ? "font-bold text-warning" : "font-semibold text-ink/70"}`}>{formatCurrency(r.saldoPorCobrar)}</span>
                            {r.autorizadoFuturo > 0 && (
                              <span className="text-ink/50">
                                · Autorizado, se cobra al terminar: <span className="tabular-nums text-ink/70">{formatCurrency(r.autorizadoFuturo)}</span>
                              </span>
                            )}
                            <span className="ml-auto text-accent underline decoration-accent/40 underline-offset-2 group-open:hidden">Ver detalle</span>
                            <span className="ml-auto hidden text-accent underline decoration-accent/40 underline-offset-2 group-open:inline">Ocultar detalle</span>
                          </summary>
                          <dl aria-label={`Resumen del folio ${p.folio}`} className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-edge/10 px-3 py-2 sm:grid-cols-3">
                            {cifras.map((c) => (
                              <div key={c.etiqueta} title={c.titulo} className="flex items-baseline justify-between gap-2">
                                <dt className="text-ink/50">{c.etiqueta}</dt>
                                <dd className="font-medium tabular-nums text-ink/80">{formatCurrency(c.valor)}</dd>
                              </div>
                            ))}
                            <div title="Autorizado que todavía no es cargo: se cobrará al terminar el procedimiento (menos lo recibido por adelantado)." className="col-span-full flex items-baseline justify-between gap-2 border-t border-edge/10 pt-1">
                              <dt className="text-ink/50">Autorizado, se cobrará en una etapa futura</dt>
                              <dd className="font-medium tabular-nums text-ink/80">{formatCurrency(r.autorizadoFuturo)}</dd>
                            </div>
                          </dl>
                        </details>

                        <div className="flex flex-wrap items-center gap-2">
                          {principal === "aceptar" && (
                            <button
                              onClick={() => setAceptandoId(aceptandoId === p.id ? null : p.id)}
                              className="rounded-lg border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
                            >
                              Registrar aceptación
                            </button>
                          )}
                          {principal === "abono" && (
                            <button
                              onClick={() => setAbonandoId(p.id)}
                              className="rounded-lg border border-success/50 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success transition-colors hover:bg-success/20"
                            >
                              Registrar abono
                            </button>
                          )}
                          {principal === "al_terminar" && (
                            <span className="rounded-lg border border-edge/15 bg-inset px-3 py-1.5 text-xs font-medium text-ink/60">
                              Se cobra al terminar el procedimiento
                            </span>
                          )}
                          {principal === "recibos" && (
                            <button
                              onClick={onVerRecibos}
                              className="rounded-lg border border-edge/20 px-3 py-1.5 text-xs font-semibold text-ink/80 transition-colors hover:bg-surface"
                            >
                              Ver recibos
                            </button>
                          )}
                          <MenuDesplegable etiqueta="Ver presupuesto" opciones={opcionesVer} alinear="izquierda" />
                          <MenuDesplegable etiqueta="Más opciones" opciones={opcionesMas} />
                        </div>
                      </div>
                    );
                  })()}
                  {aceptandoId === p.id && (
                    <AceptacionPropuestaPanel
                      presupuesto={p}
                      esAlternativa={Boolean(p.grupoAlternativas)}
                      modalidadInicial={
                        p.origen !== "propuesta" && cuenta.renglones.some((r) => r.presupuestoId === p.id && r.pagado > 0)
                          ? "al_aceptar"
                          : "al_realizar"
                      }
                      onCancelar={() => setAceptandoId(null)}
                      onConfirmar={(itemIds, modalidad) => {
                        setPresupuestos((prev) =>
                          aceptarPropuesta(prev, p.id, { itemIds, modalidad, fechaISO: hoyISO, porEmail: userEmail, ahoraISO: new Date().toISOString() })
                        );
                        setAceptandoId(null);
                      }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {abonandoId && (
        <GlobalAgregarPago initialPatientId={patient.id} soloPresupuestoId={abonandoId} onClose={() => setAbonandoId(null)} />
      )}

      {comparativas.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink/60">Comparativas de Rehabilitación</h3>
          <div
            className="overflow-hidden rounded-2xl border border-warning/40 bg-surface print:hidden"
            style={{ boxShadow: "0 0 16px -2px rgb(var(--warning-rgb) / 0.5)" }}
          >
            <div className="divide-y divide-edge/5">
              {comparativas.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                  <div>
                    <p className="text-sm font-medium text-ink">{c.titulo}</p>
                    <p className="text-xs text-ink/40">
                      Compara {c.opciones.length} opciones · {new Date(c.fecha).toLocaleDateString("es-MX")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingComparativa(c);
                        setView("comparativa");
                      }}
                      className="rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
                    >
                      Ver / Editar
                    </button>
                    <button
                      onClick={() => setPrintComparativa(c)}
                      title="Imprimir"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-edge/15 text-ink/50 transition-colors hover:border-accent/50 hover:text-accent"
                    >
                      <PrinterIcon />
                    </button>
                    <button
                      onClick={() => enviarComparativaGuardada(c)}
                      disabled={enviandoComparativaId === c.id}
                      title="Enviar por WhatsApp"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-success/30 text-success/70 transition-colors hover:border-success hover:text-success disabled:opacity-40"
                    >
                      <WhatsAppIcon />
                    </button>
                    <button
                      onClick={() => setComparativaAEliminar(c)}
                      title="Eliminar"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-danger/20 text-danger/50 transition-colors hover:border-danger/60 hover:text-danger"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {comparativaAEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
            <h3 className="text-base font-semibold text-ink">Eliminar comparativa</h3>
            <p className="mt-2 text-sm text-ink/70">
              Vas a eliminar la comparativa <span className="font-semibold text-ink">&quot;{comparativaAEliminar.titulo}&quot;</span>.
              Los presupuestos que compara no se ven afectados. Quedará guardado en la Papelera por si necesitas recuperarlo.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setComparativaAEliminar(null)}
                className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setComparativasPaciente(patient.id, (prev) => prev.filter((c) => c.id !== comparativaAEliminar.id));
                  desmarcarAlternativas(comparativaAEliminar);
                  setComparativaAEliminar(null);
                }}
                className="flex-1 rounded-lg bg-danger py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {presupuestoAEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
            <h3 className="text-base font-semibold text-ink">Eliminar presupuesto</h3>
            <p className="mt-2 text-sm text-ink/70">
              Vas a eliminar el presupuesto <span className="font-semibold text-ink">#{presupuestoAEliminar.folio}</span>{" "}
              por <span className="font-semibold text-ink">{formatCurrency(presupuestoAEliminar.total)}</span>. Quedará guardado en la Papelera por si necesitas recuperarlo.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setPresupuestoAEliminar(null)}
                className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setPresupuestos((prev) => prev.filter((b) => b.id !== presupuestoAEliminar.id));
                  setPresupuestoAEliminar(null);
                }}
                className="flex-1 rounded-lg bg-danger py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {vistaPreviaFolio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-edge/10 bg-modal-solid">
            <div className="flex items-center justify-between gap-3 border-b border-edge/10 p-4">
              <h3 className="text-sm font-semibold text-ink">Vista previa — folio {vistaPreviaFolio.folio}</h3>
              <button
                onClick={() => setVistaPreviaFolio(null)}
                className="rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 hover:bg-surface"
              >
                Cerrar
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <PresupuestoTotalImpreso
                presupuestos={[vistaPreviaFolio]}
                fechaLarga={fechaLargaHoy()}
                pacienteNombre={patient.name}
                pacienteCorreo={patient.email ?? ""}
                pacienteTelefono={patient.phone}
                modoVistaPrevia
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-edge/10 p-4">
              <button
                onClick={() => {
                  const p = vistaPreviaFolio;
                  setVistaPreviaFolio(null);
                  setPrintTarget(p);
                }}
                className="rounded-lg border border-edge/15 px-4 py-2 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
              >
                Imprimir
              </button>
              <button
                onClick={() => {
                  const p = vistaPreviaFolio;
                  setVistaPreviaFolio(null);
                  enviarPresupuestoGuardado(p);
                }}
                className="rounded-lg border border-success/40 px-4 py-2 text-xs font-semibold text-success transition-colors hover:bg-success/10"
              >
                Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {printTarget && (
        <PresupuestoImpreso
          folio={printTarget.folio}
          fechaLarga={fechaLargaHoy()}
          medico={printTarget.medico}
          pacienteNombre={patient.name}
          pacienteCorreo={patient.email ?? ""}
          pacienteTelefono={patient.phone}
          diagnostico={printTarget.diagnostico}
          items={printTarget.items}
          total={printTarget.total}
        />
      )}

      {printAll && (
        <PresupuestoTotalImpreso
          presupuestos={presupuestosParaCompleto}
          fechaLarga={fechaLargaHoy()}
          pacienteNombre={patient.name}
          pacienteCorreo={patient.email ?? ""}
          pacienteTelefono={patient.phone}
        />
      )}

      {vistaPreviaCompleto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-edge/10 bg-modal-solid">
            <div className="flex items-center justify-between gap-3 border-b border-edge/10 p-4">
              <h3 className="text-sm font-semibold text-ink">Vista previa — presupuesto completo</h3>
              <button
                onClick={() => setVistaPreviaCompleto(false)}
                className="rounded-lg border border-edge/15 px-3 py-1.5 text-xs font-semibold text-ink/70 hover:bg-surface"
              >
                Cerrar
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <AvisoNoCabeEnHoja
                mostrar={
                  presupuestosParaCompleto.length > 3 ||
                  presupuestosParaCompleto.reduce((sum, p) => sum + p.items.length, 0) > 15
                }
              >
                Estás juntando {presupuestosParaCompleto.length} folio(s) — con varios presupuestos
                es más fácil que el documento no quepa en una sola hoja. Revisa la vista previa de
                abajo con cuidado antes de imprimir o enviar.
              </AvisoNoCabeEnHoja>
              <PresupuestoTotalImpreso
                presupuestos={presupuestosParaCompleto}
                fechaLarga={fechaLargaHoy()}
                pacienteNombre={patient.name}
                pacienteCorreo={patient.email ?? ""}
                pacienteTelefono={patient.phone}
                modoVistaPrevia
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-edge/10 p-4">
              <button
                onClick={() => {
                  setVistaPreviaCompleto(false);
                  setPrintAll(true);
                }}
                className="rounded-lg border border-edge/15 px-4 py-2 text-xs font-semibold text-ink/70 transition-colors hover:bg-surface"
              >
                Imprimir
              </button>
              <button
                onClick={() => {
                  setVistaPreviaCompleto(false);
                  enviarPresupuestoCompleto();
                }}
                disabled={enviandoCompleto}
                className="rounded-lg border border-success/40 px-4 py-2 text-xs font-semibold text-success transition-colors hover:bg-success/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {printComparativa && (
        <ComparativaImpresa
          comparativa={printComparativa}
          presupuestos={presupuestos}
          pacienteNombre={patient.name}
          fechaLarga={fechaLargaHoy()}
        />
      )}

      {waUrlPendiente && (
        <AbrirWhatsAppPrompt waUrl={waUrlPendiente} onCerrar={() => setWaUrlPendiente(null)} />
      )}
    </div>
  );
}

const estadoColorResumen: Record<string, string> = {
  Agendada: "bg-ink/10 text-ink/60",
  Confirmada: "bg-info/10 text-info",
  "En espera": "bg-accent/10 text-accent",
  Atendida: "bg-success/10 text-success",
  Reagendada: "bg-warning/10 text-warning",
  Cancelada: "bg-danger/10 text-danger",
  "No Asistió": "bg-danger/20 text-danger",
};

/** Suma meses a una fecha ISO ("YYYY-MM-DD") respetando el desbordamiento
 * de mes de JS Date (ej. 31 de enero + 1 mes = 3 de marzo, no 31 de
 * febrero) — aceptable para una sugerencia, no para un cálculo exacto. */
function addMonthsISO(fechaISO: string, months: number): string {
  const d = new Date(`${fechaISO}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** Meses calendario completos entre dos fechas ISO (no solo días/30) — un
 * paciente visto el 15 de enero sigue "en el mes 0" hasta el 15 de febrero,
 * no antes. */
function mesesEntreFechasISO(desdeISO: string, hastaISO: string): number {
  const desde = new Date(`${desdeISO}T00:00:00`);
  const hasta = new Date(`${hastaISO}T00:00:00`);
  let meses = (hasta.getFullYear() - desde.getFullYear()) * 12 + (hasta.getMonth() - desde.getMonth());
  if (hasta.getDate() < desde.getDate()) meses -= 1;
  return Math.max(0, meses);
}

/** Color según qué tan reciente fue la última consulta — verde: menos de 6
 * meses, amarillo: de 6 a 12 meses, rojo: más de un año. */
function colorUltimaCita(fechaISO: string, hoyISO: string): string {
  const meses = mesesEntreFechasISO(fechaISO, hoyISO);
  if (meses < 6) return "text-success";
  if (meses < 12) return "text-warning";
  return "text-danger";
}

function ExpedienteSidePanel({
  citasFuturas,
  ultimaCita,
  sugerirPrevencion,
  horarioPreferente,
  formatDate,
}: {
  citasFuturas: CitaAgenda[];
  ultimaCita: CitaAgenda | undefined;
  sugerirPrevencion: boolean;
  /** Cuándo le acomoda venir (Datos del paciente) — para saber cuándo proponerle su próxima cita. */
  horarioPreferente?: HorarioPreferente | null;
  formatDate: (date: string) => string;
}) {
  const hoyISO = toISODate(new Date());
  const fechaSugerida = ultimaCita ? addMonthsISO(ultimaCita.fecha, 6) : null;
  const mostrarSugerencia = sugerirPrevencion && citasFuturas.length === 0 && fechaSugerida;
  const sugerenciaVencida = mostrarSugerencia && fechaSugerida! <= hoyISO;

  return (
    <div className="space-y-6 print:hidden">
      <div className="rounded-2xl border border-edge/10 bg-surface p-5">
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wide text-ink/50">
          Resumen de Citas
        </h3>

        {ultimaCita && (
          <p className="mb-3 text-xs text-ink/50">
            Última cita:{" "}
            <span className={`font-medium ${colorUltimaCita(ultimaCita.fecha, hoyISO)}`}>
              {formatDate(ultimaCita.fecha)}
            </span>
          </p>
        )}

        {describirHorarioPreferente(horarioPreferente) && (
          <div className="mb-3 rounded-lg border border-edge/10 bg-inset p-3 text-xs text-ink/60">
            <span className="font-semibold uppercase tracking-wide text-ink/40">Prefiere: </span>
            {describirHorarioPreferente(horarioPreferente)}
            {citasFuturas.length === 0 && (
              <span className="mt-1 block text-ink/50">
                Próximos días que le acomodan: {proximasPropuestasDeCita(horarioPreferente, new Date(), 3).map((p) => p.etiqueta).join(" · ")}
              </span>
            )}
          </div>
        )}

        {mostrarSugerencia && (
          <div
            className={`mb-3 rounded-lg border p-3 text-xs ${
              sugerenciaVencida
                ? "border-accent/30 bg-accent/10 text-accent"
                : "border-edge/10 bg-inset text-ink/50"
            }`}
          >
            {sugerenciaVencida ? "Prevención sugerida desde el " : "Prevención sugerida: "}
            <span className="font-medium">{formatDate(fechaSugerida!)}</span>
          </div>
        )}

        {citasFuturas.length === 0 ? (
          <p className="text-xs text-ink/40">Sin próximas citas agendadas</p>
        ) : (
          <div className="space-y-3">
            {citasFuturas.map((cita) => (
              <div key={cita.id} className="rounded-lg border border-edge/10 bg-inset p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">
                    {formatFechaCita(cita.fecha)} · {cita.horaInicio}
                    <MarcaPendiente tipo="cita" id={cita.id} className="ml-2" />
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${estadoColorResumen[cita.estatus]}`}
                  >
                    {cita.estatus}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink/50">{cita.tratamientos.join(", ") || "—"}</p>
                {textoMotivoNoAsistencia(cita) && (
                  <p className="mt-0.5 text-xs text-ink/60">Motivo: {textoMotivoNoAsistencia(cita)}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Expediente({
  patient,
  avatarColor,
  initials,
  formatDate,
  calculateAge,
  initialTab,
  initialCitaId,
  onTabApplied,
  onBack,
}: {
  patient: Patient;
  avatarColor: string;
  initials: string;
  formatDate: (date: string) => string;
  calculateAge: (date: string) => number | null;
  initialTab?: string;
  initialCitaId?: string;
  onTabApplied?: () => void;
  onBack: () => void;
}) {
  const [activeTab, setActiveTab] = useState<ExpedienteTab>(expedienteTabs[0]);
  // La cita con la que se llegó a Notas de Evolución. `initialCitaId` desaparece en cuanto se
  // aplica la pestaña (onTabApplied), antes de que la pestaña llegue a montarse — por eso se
  // guarda aquí, hasta que se cambie de pestaña.
  const [citaIdDeLlegada, setCitaIdDeLlegada] = useState<string | undefined>(undefined);
  // Arrastrar con mouse para desplazar el carrusel de pestañas — el dedo ya
  // lo hace nativo en celular/tablet; esto es para poder usarlo con mouse
  // en computadora.
  const tabsRef = useRef<HTMLDivElement>(null);
  const arrastreTabsRef = useRef({ activo: false, inicioX: 0, scrollInicio: 0, seMovio: false });
  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      const st = arrastreTabsRef.current;
      if (!st.activo || !tabsRef.current) return;
      const dx = e.pageX - st.inicioX;
      if (Math.abs(dx) > 4) st.seMovio = true;
      tabsRef.current.scrollLeft = st.scrollInicio - dx;
    }
    function onMouseUp() {
      arrastreTabsRef.current.activo = false;
    }
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  // Puente entre Historia Clínica y Presupuestos: al elegir diagnósticos del
  // odontograma y darle "Agregar a presupuesto", esto se llena y se cambia
  // de pestaña — PresupuestosTab lo consume para abrir Nuevo Presupuesto ya
  // prellenado, y lo limpia (onConsumirPrefillPresupuesto) al guardar.
  const [prefillPresupuesto, setPrefillPresupuesto] = useState<PresupuestoPrefillItem[] | null>(null);
  const [tipoDocumentoFirma, setTipoDocumentoFirma] = useState<"general" | "ortodoncia">("general");
  const {
    presupuestosPorPaciente,
    setPresupuestosPaciente,
    pagosPorPaciente,
    setPagosPaciente,
    devolucionesPorPaciente,
    cargarDatosPaciente,
    notasEvolucionPorPaciente,
    clinicInfo,
    updatePatient,
    perfilDoctor: perfilClinica,
    citas,
    recetasLog,
    recursos,
    formatosWhatsapp,
    puedeVerFinanzas,
    puedeCobrar,
    permisoClinico,
    miRol,
    historiaClinicaTemplate,
    historiaClinicaPorPaciente,
    setCambiosSinGuardar,
    confirmarSalirSinGuardar,
    irAExpediente,
    irAPagina,
    setAyudaContexto,
  } = usePatientData();
  const { prepararInterconsulta, verInterconsulta } = useMoConecta();

  // Publica la pestaña activa para que el Asistente flotante muestre ayuda
  // específica (ej. "cómo hacer un pago") en vez de solo "Pacientes" —
  // vuelve a null al salir del expediente para no dejar un contexto viejo.
  useEffect(() => {
    setAyudaContexto(`pacientes-${activeTab}`);
    return () => setAyudaContexto(null);
  }, [activeTab, setAyudaContexto]);

  // Historia Clínica y Datos del Paciente avisan aquí (vía contexto) cuando
  // tienen ediciones sin guardar — antes se perdían silenciosamente al
  // cambiar de pestaña dentro del expediente o volver al listado.
  const cambiarTab = (tab: ExpedienteTab) => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      setActiveTab(tab);
      // La cita con la que se llegó solo vale para esa visita a Notas de Evolución.
      setCitaIdDeLlegada(undefined);
    });
  };

  const volverAPacientes = () => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      onBack();
    });
  };

  useEffect(() => {
    cargarDatosPaciente(patient.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient.id]);

  useEffect(() => {
    if (initialTab && (expedienteTabs as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab as ExpedienteTab);
      setCitaIdDeLlegada(initialCitaId);
      onTabApplied?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab, initialCitaId]);

  useEffect(() => {
    if (activeTab === "Pagos" && !puedeCobrar) setActiveTab(expedienteTabs[0]);
    if (activeTab === "Recompensas" && miRol !== "admin") setActiveTab(expedienteTabs[0]);
    if (!pestanaPermitida(activeTab, miRol, permisoClinico)) setActiveTab(expedienteTabs[0]);
  }, [activeTab, puedeCobrar, miRol, permisoClinico]);

  // Carrusel de pestañas con movimiento perpetuo, como un anuncio: se
  // desplaza solo, lento, y se detiene en cuanto el mouse/dedo se acerca —
  // igual patrón de "medir la copia real y duplicar solo si hace falta" que
  // ya usa el header del Dashboard (Dashboard.tsx) para su propio carrusel
  // infinito, para que el salto entre la copia 1 y la copia 2 sea
  // imperceptible (contenido idéntico). Sin esto, animar sin fin un
  // `scrollLeft` que nunca vuelve a 0 se saldría del contenido real.
  const primeraCopiaTabsRef = useRef<HTMLDivElement>(null);
  const [necesitaMarqueeTabs, setNecesitaMarqueeTabs] = useState(false);
  const marqueeTabsPausadoRef = useRef(false);

  useLayoutEffect(() => {
    const el = tabsRef.current;
    const primeraCopia = primeraCopiaTabsRef.current;
    if (!el || !primeraCopia) return;
    function medir() {
      if (!el || !primeraCopia) return;
      setNecesitaMarqueeTabs(primeraCopia.scrollWidth > el.clientWidth + 1);
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [puedeVerFinanzas]);

  useEffect(() => {
    if (!necesitaMarqueeTabs) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const VELOCIDAD_PX_POR_SEG = 22;
    let raf: number;
    let ultimoTs: number | null = null;

    function tick(ts: number) {
      const el = tabsRef.current;
      const anchoUnaCopia = primeraCopiaTabsRef.current?.scrollWidth ?? 0;
      if (
        el &&
        anchoUnaCopia > 0 &&
        ultimoTs !== null &&
        !marqueeTabsPausadoRef.current &&
        !arrastreTabsRef.current.activo
      ) {
        el.scrollLeft += (VELOCIDAD_PX_POR_SEG * (ts - ultimoTs)) / 1000;
        if (el.scrollLeft >= anchoUnaCopia) el.scrollLeft -= anchoUnaCopia;
      }
      ultimoTs = ts;
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [necesitaMarqueeTabs]);

  const presupuestos = presupuestosPorPaciente[patient.id] ?? [];
  const setPresupuestos: Dispatch<SetStateAction<SavedBudget[]>> = (updater) =>
    setPresupuestosPaciente(patient.id, updater);
  const pagos = pagosPorPaciente[patient.id] ?? [];
  const setPagos: Dispatch<SetStateAction<Pago[]>> = (updater) =>
    setPagosPaciente(patient.id, updater);
  const devoluciones = devolucionesPorPaciente[patient.id] ?? [];
  const patientAlergias = historiaClinicaPorPaciente[patient.id]?.alergias?.trim() || "";
  const condicionesSistemicas = condicionesSistemicasPositivas(
    historiaClinicaTemplate,
    historiaClinicaPorPaciente[patient.id] ?? { porPregunta: {} }
  );

  const preguntaPlanTratamiento = historiaClinicaTemplate.secciones
    .flatMap((s) => s.preguntas)
    .find((p) => p.tipo === "listaPrioridad");
  const faseTituloResumen: Record<string, string> = {
    I: "Fase I — Remoción de procesos infecciosos",
    II: "Fase II — Rehabilitación",
    III: "Fase III — Mantenimiento",
    Ortodoncia: "Etapa de Ortodoncia",
  };
  const planTratamientoSugerido = preguntaPlanTratamiento
    ? (() => {
        const puntos = ((historiaClinicaPorPaciente[patient.id]?.porPregunta[preguntaPlanTratamiento.id] as unknown as {
          id: string;
          texto: string;
          fase?: string;
        }[]) ?? []) as { id: string; texto: string; fase?: string }[];
        return ["I", "II", "III", "Ortodoncia"]
          .map((fase) => {
            const delFase = puntos.filter((p) => (p.fase ?? "I") === fase);
            if (delFase.length === 0) return "";
            const lineas = delFase.map((punto, i) => `${i + 1}. ${punto.texto}`).join("\n");
            return `${faseTituloResumen[fase]}:\n${lineas}`;
          })
          .filter(Boolean)
          .join("\n\n");
      })()
    : "";

  const hoyISO = toISODate(new Date());
  const citasPaciente = citas
    .filter((c) => c.patientId === patient.id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.horaInicio.localeCompare(a.horaInicio));
  const citasFuturas = citasPaciente
    .filter((c) => c.fecha >= hoyISO && c.estatus !== "Cancelada" && c.estatus !== "Reagendada")
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio));
  const ultimaCita = citasPaciente.find((c) => c.fecha < hoyISO && c.estatus !== "Cancelada");
  const ultimaConsulta = ultimaConsultaDe(
    citasPaciente,
    hoyISO,
    recetasLog.filter((r) => r.patientId === patient.id).flatMap((r) => fechaISODeReceta(r) ?? [])
  );

  const ultimaPrevencion = ultimaPrevencionDe({ citas: citasPaciente, notas: notasEvolucionPorPaciente[patient.id] ?? [], hoyISO });
  // El mensaje se abre en WhatsApp ya escrito: quien lo manda lo revisa y presiona enviar.
  const recordarLimpiezaSemestral = () => {
    const texto = mensajeRecordatorioSemestral({ nombrePaciente: patient.name, clinica: clinicInfo?.nombre, ultima: ultimaPrevencion });
    window.open(urlWhatsApp(patient.phone, texto), "_blank");
  };

  // Flechas del encabezado: navegan al expediente del paciente anterior/
  // siguiente en el orden cronológico de las citas de TODA LA SEMANA en
  // curso (lunes a domingo) — no solo el día de hoy — para poder ir
  // completando notas/pagos de días que se quedaron pendientes sin volver a
  // Pacientes en cada uno; al llegar al final de un día, sigue con el
  // primero del día siguiente de la misma semana. Se queda en la misma
  // pestaña activa.
  const inicioSemana = toISODate(getMonday(new Date()));
  const finSemana = toISODate(addDays(getMonday(new Date()), 6));
  const citasSemanaConPaciente = citas
    .filter((c) => c.fecha >= inicioSemana && c.fecha <= finSemana && c.patientId)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || timeToMinutes(a.horaInicio) - timeToMinutes(b.horaInicio));
  const indiceHoy = citasSemanaConPaciente.findIndex((c) => c.patientId === patient.id);
  const pacienteAnteriorHoy = indiceHoy > 0 ? citasSemanaConPaciente[indiceHoy - 1] : null;
  const pacienteSiguienteHoy =
    indiceHoy >= 0 && indiceHoy < citasSemanaConPaciente.length - 1
      ? citasSemanaConPaciente[indiceHoy + 1]
      : null;

  // Médico responsable: el que se asignó al paciente; si no hay, se sugiere el de su próxima cita (o la última).
  const medicosClinica = recursos.filter((r) => r.tipo === "medico");
  const medicoAsignado = medicosClinica.find((r) => r.id === patient.medicoResponsableId);
  const citaReferencia = citasFuturas[0] ?? ultimaCita;
  const medicoDeCita = citaReferencia ? medicosClinica.find((r) => r.id === (citaReferencia.medicoId || citaReferencia.recursoId)) : undefined;
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [errorPdf, setErrorPdf] = useState("");
  const descargarExpediente = async () => {
    setGenerandoPdf(true);
    setErrorPdf("");
    try {
      const { blob, nombre } = await generarExpedientePdf({
        patient,
        clinicaNombre: clinicInfo?.nombre || "",
        direccion: direccionConTelefono(perfilClinica.direccionClinica, telefonoConsultorioDe(medicoAsignado?.nombre ?? medicoDeCita?.nombre, recursos, clinicInfo?.telefono)),
        logoUrl: perfilClinica.logoClinicaUrl,
        medicoResponsable: medicoAsignado?.nombre ?? medicoDeCita?.nombre,
        historiaTemplate: historiaClinicaTemplate,
        historiaRespuestas: historiaClinicaPorPaciente[patient.id] ?? respuestasVacias,
        notas: notasEvolucionPorPaciente[patient.id] ?? [],
        recursos,
        citas,
        presupuestos,
        pagos,
        devoluciones,
        incluirFinanzas: puedeVerFinanzas,
      });
      descargarBlob(blob, nombre);
    } catch {
      setErrorPdf("No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  const enviarResumen = () => {
    const edad = calculateAge(patient.birthDate);
    const texto = buildResumenExpediente(
      patient,
      edad,
      formatDate,
      presupuestos,
      pagos,
      citasFuturas,
      puedeVerFinanzas
    );
    const telefono = patient.phone.replace(/\D/g, "");
    window.open(`https://wa.me/${telefono}?text=${encodeURIComponent(texto)}`, "_blank");
  };

  // Formatos de WhatsApp propios de la clínica (Administración → Formatos WhatsApp): se mandan al paciente con sus datos.
  const formatosPropios = formatosWhatsapp.personalizados ?? [];
  const enviarFormatoPropio = (formatoId: string) => {
    const formato = formatosPropios.find((f) => f.id === formatoId);
    if (!formato) return;
    const hoy = new Date();
    const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    const texto = renderPlantilla(formato.texto, {
      clinica: clinicInfo?.nombre || "tu consultorio dental",
      paciente: patient.name,
      // Sin médico asignado ni cita, "te escribe  de…" quedaría con un hueco.
      medico: medicoAsignado?.nombre ?? medicoDeCita?.nombre ?? "tu odontólogo(a)",
      fecha: formatFechaLarga(hoyIso),
    });
    // Con la lada de México si el número trae solo los 10 dígitos (wa.me exige el número completo).
    window.open(urlWhatsApp(patient.phone, texto), "_blank");
  };

  const tabsVisibles = expedienteTabs.filter(
    (tab) => (tab !== "Pagos" || puedeCobrar) && (tab !== "Recompensas" || miRol === "admin") && pestanaPermitida(tab, miRol, permisoClinico)
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-edge/10 bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={volverAPacientes}
            className="flex items-center gap-2 rounded-full border border-edge/20 bg-field px-3.5 py-1.5 text-xs font-semibold text-ink/80 transition-colors hover:border-accent/50 hover:text-accent"
          >
            <span aria-hidden>←</span> Volver a pacientes
          </button>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/50">Expediente</span>
        </div>

        {/* En pantalla angosta todo se apila (identidad arriba, botones debajo a todo lo ancho); en ancha, identidad a la izquierda y botones a la derecha. */}
        <div className="mt-4 flex flex-col gap-4 border-t border-edge/10 pt-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-lg font-bold text-black ring-4 ring-white/40 sm:h-[4.5rem] sm:w-[4.5rem] sm:text-xl"
              style={{ backgroundColor: avatarColor }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <h2 className="text-xl font-semibold leading-tight text-ink sm:text-2xl">{formatNombreConEdad(patient.name, patient.birthDate)}</h2>
                <div className="mt-1">
                  <EstrellasPaciente
                    citas={citasPaciente}
                    manual={patient.calificacionManual}
                    onCambiar={(valor) => updatePatient(patient.id, { calificacionManual: valor ?? undefined })}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-ink/80">
                {patient.phone && <span className="whitespace-nowrap rounded-full border border-edge/15 bg-field px-2.5 py-1">📞 {patient.phone}</span>}
                {patient.birthDate && (
                  <span className="whitespace-nowrap rounded-full border border-edge/15 bg-field px-2.5 py-1">
                    🎂 {formatDate(patient.birthDate)} · {formatEdad(patient.birthDate)}
                  </span>
                )}
                {/* Para ver de un vistazo quién dejó de venir: fecha de la última consulta y hace cuánto fue. */}
                <span
                  title={
                    ultimaConsulta && !ultimaConsulta.atendida
                      ? "Ninguna cita de este paciente está marcada como Atendida ni tiene recetas: se muestra la última cita que no se canceló."
                      : ultimaConsulta?.origen === "receta"
                        ? "Fecha de su última receta (no hay una cita atendida más reciente)"
                        : "Fecha de la última cita marcada como Atendida"
                  }
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 ${
                    !ultimaConsulta || ultimaConsulta.nivel === "reciente"
                      ? "border-edge/15 bg-field"
                      : ultimaConsulta.nivel === "revisar"
                        ? "border-warning/40 bg-warning/10 text-warning"
                        : "border-danger/40 bg-danger/10 text-danger"
                  }`}
                >
                  🦷{" "}
                  {ultimaConsulta ? (
                    <>
                      Última consulta: {formatDate(ultimaConsulta.fecha)} · {textoHace(ultimaConsulta)}
                      {ultimaConsulta.nivel !== "reciente" && (citasFuturas.length > 0 ? " · ya tiene cita" : " · toca consulta")}
                    </>
                  ) : citasFuturas.length > 0 ? (
                    "Aún sin consultas · ya tiene cita"
                  ) : (
                    "Aún sin consultas registradas"
                  )}
                </span>
                {/* Prevención: cuándo fue su última limpieza o tratamiento preventivo, y un botón para recordarle que conviene cada seis meses. */}
                <span
                  title={
                    ultimaPrevencion
                      ? `${ultimaPrevencion.nombre} · se toma de ${ultimaPrevencion.origen === "nota" ? "una nota de evolución" : "una cita marcada como Atendida"}`
                      : "No hay una nota de evolución ni una cita atendida con limpieza, profilaxis, flúor o selladores"
                  }
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 ${
                    !ultimaPrevencion
                      ? "border-edge/15 bg-field"
                      : ultimaPrevencion.nivel === "reciente"
                        ? "border-edge/15 bg-field"
                        : ultimaPrevencion.nivel === "revisar"
                          ? "border-warning/40 bg-warning/10 text-warning"
                          : "border-danger/40 bg-danger/10 text-danger"
                  }`}
                >
                  🪥{" "}
                  {ultimaPrevencion ? (
                    <>
                      Última limpieza: {formatDate(ultimaPrevencion.fecha)} · {textoHace(ultimaPrevencion)}
                      {ultimaPrevencion.nivel !== "reciente" && " · toca limpieza"}
                    </>
                  ) : (
                    "Sin limpieza ni tratamiento preventivo registrado"
                  )}
                </span>
                {patient.phone && (
                  <button
                    type="button"
                    onClick={recordarLimpiezaSemestral}
                    title="Abre WhatsApp con un mensaje que le recuerda por qué conviene la limpieza cada seis meses"
                    className="whitespace-nowrap rounded-full border border-success/40 bg-success/10 px-2.5 py-1 font-semibold text-success transition-colors hover:bg-success/20"
                  >
                    Recordar limpieza semestral
                  </button>
                )}
              </div>

              <label className="block text-xs text-ink/80">
                <span className="mb-1 block font-semibold uppercase tracking-wide text-ink/60">🩺 Médico responsable</span>
                <select
                  value={medicoAsignado?.id ?? ""}
                  onChange={(e) => updatePatient(patient.id, { medicoResponsableId: e.target.value || undefined })}
                  aria-label="Médico responsable del paciente"
                  className="w-full max-w-sm rounded-lg border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-ink outline-none focus:border-accent"
                >
                  <option value="">{medicoDeCita ? `Sin asignar (según su cita: ${medicoDeCita.nombre})` : "Sin asignar"}</option>
                  {medicosClinica.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:justify-end">
            <button
              onClick={descargarExpediente}
              disabled={generandoPdf}
              title="Descargar el expediente completo en PDF: datos, antecedentes, notas de evolución, citas y pagos"
              className="flex items-center justify-center gap-2 rounded-lg border border-edge/30 bg-field px-3 py-2 text-xs font-semibold text-ink/90 transition-colors hover:bg-surface2 disabled:opacity-60"
            >
              {generandoPdf ? "Generando PDF…" : "Descargar expediente (PDF)"}
            </button>

            <button
              onClick={enviarResumen}
              title="Enviar resumen del expediente al paciente por WhatsApp"
              className="flex items-center justify-center gap-2 rounded-lg border border-success/50 bg-success/10 px-3 py-2 text-xs font-semibold text-success transition-colors hover:bg-success/20"
            >
              <WhatsAppIcon />
              Enviar resumen al paciente
            </button>

            {formatosPropios.length > 0 && (
              <select
                value=""
                onChange={(e) => enviarFormatoPropio(e.target.value)}
                aria-label="Enviar un formato de WhatsApp al paciente"
                title="Enviar uno de tus formatos de WhatsApp a este paciente (se editan en Administración → Formatos WhatsApp)"
                className="rounded-lg border border-success/50 bg-success/10 px-3 py-2 text-xs font-semibold text-success outline-none transition-colors hover:bg-success/20"
              >
                <option value="">Enviar formato…</option>
                {formatosPropios.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => cambiarTab("MO Conecta")}
              title="Ver interconsultas de este paciente en MO Conecta"
              className="flex items-center justify-center gap-2 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
            >
              MO Conecta
            </button>
            {errorPdf && <span className="text-xs text-danger sm:col-span-3">{errorPdf}</span>}
          </div>
        </div>

        {/* Paciente anterior y siguiente de la agenda de la semana, con las flechas en medio. En pantalla angosta las flechas pasan abajo, centradas. */}
        <div className="mt-4 grid grid-cols-2 items-start gap-x-3 gap-y-3 border-t border-edge/10 pt-4 text-[11px] leading-snug sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <span className={pacienteAnteriorHoy ? "font-medium text-ink/80" : "text-ink/50"}>
            {pacienteAnteriorHoy ? (
              <>
                <span className="block text-[10px] uppercase tracking-wide text-ink/50">Anterior</span>
                {pacienteAnteriorHoy.paciente} · {formatFechaCita(pacienteAnteriorHoy.fecha)} {pacienteAnteriorHoy.horaInicio}
              </>
            ) : (
              "Sin paciente anterior en la agenda de esta semana"
            )}
          </span>
          <div className="order-last col-span-2 flex items-center justify-center gap-3 sm:order-none sm:col-span-1">
            <button
              onClick={() => pacienteAnteriorHoy && irAExpediente(pacienteAnteriorHoy.patientId!, activeTab)}
              disabled={!pacienteAnteriorHoy}
              aria-label="Paciente anterior de la agenda"
              title={
                pacienteAnteriorHoy
                  ? `Expediente anterior en la agenda de esta semana: ${pacienteAnteriorHoy.paciente} (${formatFechaCita(pacienteAnteriorHoy.fecha)} ${pacienteAnteriorHoy.horaInicio})`
                  : "No hay un paciente anterior en la agenda de esta semana"
              }
              className={`flex h-10 w-10 items-center justify-center rounded-full border text-base font-semibold transition-colors disabled:cursor-not-allowed ${
                pacienteAnteriorHoy ? "border-accent/50 bg-accent/10 text-accent hover:bg-accent/20" : "border-edge/15 text-ink/30"
              }`}
            >
              ←
            </button>
            <button
              onClick={() => pacienteSiguienteHoy && irAExpediente(pacienteSiguienteHoy.patientId!, activeTab)}
              disabled={!pacienteSiguienteHoy}
              aria-label="Paciente siguiente de la agenda"
              title={
                pacienteSiguienteHoy
                  ? `Expediente siguiente en la agenda de esta semana: ${pacienteSiguienteHoy.paciente} (${formatFechaCita(pacienteSiguienteHoy.fecha)} ${pacienteSiguienteHoy.horaInicio})`
                  : "No hay un paciente siguiente en la agenda de esta semana"
              }
              className={`flex h-10 w-10 items-center justify-center rounded-full border text-base font-semibold transition-colors disabled:cursor-not-allowed ${
                pacienteSiguienteHoy ? "border-accent/50 bg-accent/10 text-accent hover:bg-accent/20" : "border-edge/15 text-ink/30"
              }`}
            >
              →
            </button>
          </div>
          <span className={`text-right ${pacienteSiguienteHoy ? "font-medium text-ink/80" : "text-ink/50"}`}>
            {pacienteSiguienteHoy ? (
              <>
                <span className="block text-[10px] uppercase tracking-wide text-ink/50">Siguiente</span>
                {pacienteSiguienteHoy.paciente} · {formatFechaCita(pacienteSiguienteHoy.fecha)} {pacienteSiguienteHoy.horaInicio}
              </>
            ) : (
              "Sin paciente siguiente en la agenda de esta semana"
            )}
          </span>
        </div>
      </div>

      <ExpedienteCompartiendoAviso
        patientId={patient.id}
        onAbrirCaso={(interconsultaId) => {
          verInterconsulta(interconsultaId, { patientId: patient.id, patientName: patient.name });
          irAPagina("mo-conecta");
        }}
      />

      {patientAlergias && !esNegacionAlergia(patientAlergias) && (
        <div className="flex items-start gap-3 rounded-2xl border border-danger bg-danger/15 p-4 text-sm text-danger print:hidden">
          <span className="mt-0.5 text-lg">⚠️</span>
          <p>
            <span className="font-bold uppercase tracking-wide">Alergias: </span>
            {patientAlergias}
          </p>
        </div>
      )}

      {condicionesSistemicas.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-accent bg-accent/15 p-4 text-sm text-accent print:hidden">
          <span className="mt-0.5 text-lg">⚕️</span>
          <div>
            <span className="font-bold uppercase tracking-wide">
              Diagnóstico sistémico / antecedentes relevantes:{" "}
            </span>
            {condicionesSistemicas
              .map((c) => (c.detalle === "Sí" ? c.etiqueta : `${c.etiqueta}: ${c.detalle}`))
              .join(" · ")}
          </div>
        </div>
      )}

      <div className="relative border-b border-edge/10 pb-4 print:hidden">
        <div
          ref={tabsRef}
          onMouseDown={(e) => {
            arrastreTabsRef.current = {
              activo: true,
              inicioX: e.pageX,
              scrollInicio: tabsRef.current?.scrollLeft ?? 0,
              seMovio: false,
            };
          }}
          onClickCapture={(e) => {
            if (arrastreTabsRef.current.seMovio) {
              e.stopPropagation();
              e.preventDefault();
            }
          }}
          onMouseEnter={() => {
            marqueeTabsPausadoRef.current = true;
          }}
          onMouseLeave={() => {
            marqueeTabsPausadoRef.current = false;
          }}
          onTouchStart={() => {
            marqueeTabsPausadoRef.current = true;
          }}
          onTouchEnd={() => {
            marqueeTabsPausadoRef.current = false;
          }}
          className="flex cursor-grab gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
        >
          <div ref={primeraCopiaTabsRef} className="flex shrink-0 gap-2">
            {tabsVisibles.map((tab) => (
              <TabButton key={tab} tab={tab} activo={activeTab === tab} onClick={() => cambiarTab(tab)} />
            ))}
          </div>
          {necesitaMarqueeTabs && (
            <div className="flex shrink-0 gap-2" aria-hidden="true">
              {tabsVisibles.map((tab) => (
                <TabButton
                  key={`dup-${tab}`}
                  tab={tab}
                  activo={activeTab === tab}
                  onClick={() => cambiarTab(tab)}
                  tabIndex={-1}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className={`grid grid-cols-1 items-start gap-6 ${
          activeTab === "Pagos" ? "" : "lg:grid-cols-[1fr_300px]"
        }`}
      >
        <div className="min-w-0">
          {activeTab === "Plan de Tratamiento y Presupuesto" && (
            <PresupuestosTab
              patient={patient}
              presupuestos={presupuestos}
              setPresupuestos={setPresupuestos}
              planTratamientoSugerido={planTratamientoSugerido}
              prefillPresupuesto={prefillPresupuesto}
              onConsumirPrefillPresupuesto={() => setPrefillPresupuesto(null)}
              onCargarPrefill={(items) => setPrefillPresupuesto(items)}
              onVerRecibos={() => cambiarTab("Pagos")}
            />
          )}
          {activeTab === "Datos del Paciente" && (
            <DatosPaciente patient={patient} formatDate={formatDate} onEliminado={onBack} />
          )}
          {activeTab === "Flujo de Formatos" && (
            <FlujoFormatos
              patient={patient}
              onIrAPestana={(pestana) => {
                if ((expedienteTabs as readonly string[]).includes(pestana)) cambiarTab(pestana as ExpedienteTab);
              }}
            />
          )}
          {activeTab === "Historia Clínica" && (
            <HistoriaClinica
              patientId={patient.id}
              onAgregarAPresupuesto={(items) => {
                setPrefillPresupuesto(items);
                setActiveTab("Plan de Tratamiento y Presupuesto");
              }}
              onVerPresupuestos={() => setActiveTab("Plan de Tratamiento y Presupuesto")}
              onVerFotografias={() => setActiveTab("Fotografías")}
            />
          )}
          {activeTab === "Listado de Citas" && <ListadoCitas citas={citasPaciente} recursos={recursos} />}
          {activeTab === "Fotografías" && <Fotografias patientId={patient.id} />}
          {activeTab === "Pagos" && (
            <Pagos
              patientId={patient.id}
              patientName={patient.name}
              presupuestos={presupuestos}
              pagos={pagos}
              devoluciones={devoluciones}
              setPagos={setPagos}
            />
          )}
          {activeTab === "Consentimientos Informados" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setTipoDocumentoFirma("general")}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tipoDocumentoFirma === "general"
                      ? "border-accent/60 bg-accent/15 text-accent"
                      : "border-edge/15 text-ink/60 hover:bg-surface"
                  }`}
                >
                  Consentimiento Informado General
                </button>
                <button
                  type="button"
                  onClick={() => setTipoDocumentoFirma("ortodoncia")}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tipoDocumentoFirma === "ortodoncia"
                      ? "border-accent/60 bg-accent/15 text-accent"
                      : "border-edge/15 text-ink/60 hover:bg-surface"
                  }`}
                >
                  Contrato de Servicios — Ortodoncia
                </button>
              </div>
              {tipoDocumentoFirma === "general" ? (
                <ConsentimientoInformado patient={patient} />
              ) : (
                <ContratoOrtodoncia patient={patient} />
              )}
            </div>
          )}
          {activeTab === "Recompensas" && <CashbackPaciente patientId={patient.id} patientName={patient.name} />}
          {activeTab === "Laboratorios" && <Laboratorios patientId={patient.id} />}
          {activeTab === "Notas de Evolución y Seguimiento" && (
            <NotasEvolucionTab key={citaIdDeLlegada ?? "sin-cita"} patientId={patient.id} citaId={citaIdDeLlegada} />
          )}
          {activeTab === "MO Conecta" && (
            <InterconsultasPaciente
              patientId={patient.id}
              onSolicitar={() => {
                prepararInterconsulta(patient.id, patient.name);
                irAPagina("mo-conecta");
              }}
              onAbrirCaso={(interconsultaId) => {
                verInterconsulta(interconsultaId, { patientId: patient.id, patientName: patient.name });
                irAPagina("mo-conecta");
              }}
            />
          )}
          {activeTab === "Membresía" && (
            <MembresiaTab patientId={patient.id} patientName={patient.name} />
          )}
          {activeTab !== "Plan de Tratamiento y Presupuesto" &&
            activeTab !== "Datos del Paciente" &&
            activeTab !== "Flujo de Formatos" &&
            activeTab !== "Historia Clínica" &&
            activeTab !== "Listado de Citas" &&
            activeTab !== "Fotografías" &&
            activeTab !== "Pagos" &&
            activeTab !== "Membresía" &&
            activeTab !== "Recompensas" &&
            activeTab !== "Consentimientos Informados" &&
            activeTab !== "Laboratorios" &&
            activeTab !== "Notas de Evolución y Seguimiento" &&
            activeTab !== "MO Conecta" && (
              <div className="rounded-2xl border border-dashed border-edge/15 bg-surface p-10 text-center text-sm text-ink/40">
                {activeTab} — próximamente
              </div>
            )}
        </div>

        <ExpedienteSidePanel
          citasFuturas={citasFuturas}
          ultimaCita={ultimaCita}
          sugerirPrevencion={patient.recordatorioPrevencion !== false}
          horarioPreferente={patient.horarioPreferente}
          formatDate={formatDate}
        />
      </div>
    </div>
  );
}
