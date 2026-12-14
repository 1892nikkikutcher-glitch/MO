"use client";

import { useEffect, useMemo, useState } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { useMoConecta } from "@/context/MoConectaContext";
import { casosPorAtender } from "@/lib/casosConectados";
import { casosConcluidosCompartiendo } from "@/lib/compartirExpedienteEstado";
import { formatCurrency } from "@/lib/patientData";
import { agruparLaboratoriosPendientes, parseFechaEntrega, type RangoPeriodo } from "@/lib/dashboardMetrics";
import {
  diasDesde,
  estadoDocumentacionDeCita,
  prioridadPorAntiguedad,
  textoAntiguedad,
  type EstadoDocumentacion,
} from "@/lib/documentacionPendiente";
import { incidentesPendientesDeSeguimiento, VENTANA_INCIDENTES_DIAS } from "@/lib/incidentesPendientes";
import { DIAS_AVISO_MANTENIMIENTO, resumenMantenimiento } from "@/lib/mantenimientoEquipos";
import { pagosPendientesDeFacturar, totalDePagos } from "@/lib/facturacion";
import { primerosPendientes } from "@/lib/primerosPendientes";
import { ajustePendiente, type ConfigAjustePrecios } from "@/lib/ajustePreciosInflacion";
import { EVENTO_INICIAR_GUIA } from "@/components/GuiaPrimerPaciente";
import LaboratoriosPendientesPanel from "./LaboratoriosPendientesPanel";
import SolicitarInstalacionModal, { claveInstalacionSolicitada } from "@/components/SolicitarInstalacionModal";
import { usePrivacidad } from "@/context/PrivacidadContext";
import DocumentacionPendientePanel, { type AtencionPendiente } from "./DocumentacionPendientePanel";

// Los pacientes y las citas llegan por suscripción: antes de este tiempo "no hay pacientes" puede ser solo "no ha cargado".
const ESPERA_DATOS_MS = 2500;

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type PrioridadAlerta = "baja" | "media" | "alta";
type CategoriaAlerta =
  | "documentacion"
  | "inventario"
  | "financiero"
  | "laboratorio"
  | "agenda"
  | "asistencia"
  | "perfil"
  | "configuracion"
  | "conecta";

const ORDEN_PRIORIDAD: Record<PrioridadAlerta, number> = { alta: 0, media: 1, baja: 2 };

type Alerta = {
  key: string;
  emoji: string;
  texto: string;
  /** Independiente del emoji — el emoji es solo presentación visual, el
   * orden final depende exclusivamente de este campo (ver sort al final). */
  prioridad: PrioridadAlerta;
  categoria: CategoriaAlerta;
  onClick: () => void;
};

/** Sección administrativa "Requieren Atención" — cada fila es una alerta
 * accionable que lleva directo al lugar donde se puede resolver. Solo
 * incluye alertas que se pueden calcular con datos reales; ver el resto de
 * la lista pedida (tratamientos sin próxima cita, control de ortodoncia
 * atrasado) en el mensaje de resumen — no hay dato confiable para esas
 * todavía.
 *
 * Las alertas basadas en citas con fecha (inasistencias, notas de
 * evolución pendientes) SÍ reaccionan a `rango` — se recalculan sobre el
 * periodo elegido arriba en vez de una ventana fija. Las que son un estado
 * ACTUAL sin historial (saldo pendiente, presupuestos por seguimiento,
 * materiales, laboratorios, firma, horario) se quedan fijas a hoy sin
 * importar `rango`: no hay forma de saber "cómo estaban en agosto" sin
 * guardar un historial que hoy no existe — recortarlas por periodo
 * mostraría un dato incompleto o inventado, no uno real. */
export default function AttentionAlerts({ rango }: { rango: RangoPeriodo }) {
  const {
    puedeVerFinanzas,
    citas,
    saldosPendientes,
    presupuestosPendientesDetalle,
    laboratoriosPendientes,
    irAPagina,
    irAExpediente,
    recursos,
    horario,
    horarioCargado,
    articulosFaltantes,
    notasEvolucionPorPaciente,
    estadoCargaNotasPorPaciente,
    cargarNotasPaciente,
    miRol,
    cashbackMovimientos,
    equipos,
    registrosEquipos,
    pagosRealizados,
    facturas,
    patients,
    clinicInfo,
    pendingInvite,
    abrirNuevaCitaDesdeInicio,
    leerConfigAjustePrecios,
    clinicUid,
  } = usePatientData();
  const [configAjustePrecios, setConfigAjustePrecios] = useState<ConfigAjustePrecios>({});
  useEffect(() => {
    if (miRol !== "admin") return;
    let vivo = true;
    void leerConfigAjustePrecios().then((c) => {
      if (vivo) setConfigAjustePrecios(c);
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [miRol]);
  const [mostrarLaboratorios, setMostrarLaboratorios] = useState(false);
  const [listaDocumentacion, setListaDocumentacion] = useState<{ titulo: string; atenciones: AtencionPendiente[] } | null>(null);
  // Con las cifras ocultas, los importes de las alertas también se enmascaran (igual que en las tarjetas).
  const { oculto: cifrasOcultas } = usePrivacidad();
  const monto = (n: number) => (cifrasOcultas ? "••••" : formatCurrency(n));
  const [mostrarInstalacion, setMostrarInstalacion] = useState(false);
  // Quien ya pidió la instalación asistida (en este navegador) deja de ver la oferta.
  const [instalacionPedida, setInstalacionPedida] = useState(true);
  useEffect(() => {
    if (!clinicUid) return;
    try {
      setInstalacionPedida(!!localStorage.getItem(claveInstalacionSolicitada(clinicUid)));
    } catch {
      setInstalacionPedida(false);
    }
  }, [clinicUid, mostrarInstalacion]);
  const [datosListos, setDatosListos] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDatosListos(true), ESPERA_DATOS_MS);
    return () => clearTimeout(t);
  }, []);
  const {
    casosRecibidos,
    casosEnviados,
    uid: miUidConecta,
    novedades: novedadesConecta,
    perfilPublico,
    cargando: cargandoConecta,
  } = useMoConecta();
  const compartiendoConcluidos = casosConcluidosCompartiendo(casosEnviados, miUidConecta).length;
  const conectaPorAtender = casosPorAtender(casosRecibidos, miUidConecta).length;

  const hoy = new Date();
  const manana = new Date(hoy);
  manana.setDate(manana.getDate() + 1);
  const mananaISO = toIso(manana);

  const gruposLab = agruparLaboratoriosPendientes(Object.values(laboratoriosPendientes.porOrden));
  const enTresDias = new Date(hoy);
  enTresDias.setDate(enTresDias.getDate() + 3);
  const proximosATresDias = gruposLab.proximos.filter((e) => {
    const fecha = parseFechaEntrega(e.fechaEntrega);
    return fecha !== null && fecha <= enTresDias;
  });

  const saldosArr = Object.values(saldosPendientes.porPaciente);
  const saldoTotal = saldosArr.reduce((s, e) => s + (e.totalPresupuestado - e.totalPagado), 0);

  const presupuestosArr = Object.values(presupuestosPendientesDetalle.porPresupuesto);
  const presupuestosTotal = presupuestosArr.reduce((s, e) => s + e.total, 0);

  const citasMananaSinConfirmar = citas.filter((c) => c.fecha === mananaISO && c.estatus === "Agendada").length;

  const noAsistieronRecientes = citas.filter(
    (c) => c.estatus === "No Asistió" && c.fecha >= rango.desdeISO && c.fecha <= rango.hastaISO
  ).length;

  const materialesFaltantes = articulosFaltantes.filter((a) => !a.surtido);

  const citasAtendidasRecientes = useMemo(
    () =>
      citas.filter(
        (c) => c.estatus === "Atendida" && c.patientId && c.fecha >= rango.desdeISO && c.fecha <= rango.hastaISO
      ),
    [citas, rango.desdeISO, rango.hastaISO]
  );

  // Para avisar de incidentes sin seguimiento también hacen falta las notas de quien se atendió en los últimos días,
  // aunque el periodo elegido arriba sea más corto.
  const desdeIncidentesISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - VENTANA_INCIDENTES_DIAS);
    return toIso(d);
  }, []);
  const patientIdsNecesarios = useMemo(
    () =>
      Array.from(
        new Set([
          ...citasAtendidasRecientes.map((c) => c.patientId as string),
          ...citas
            .filter((c) => c.estatus === "Atendida" && c.patientId && c.fecha >= desdeIncidentesISO && c.fecha <= toIso(new Date()))
            .map((c) => c.patientId as string),
        ])
      ),
    [citasAtendidasRecientes, citas, desdeIncidentesISO]
  );
  const claveIdsNecesarios = patientIdsNecesarios.join(",");

  useEffect(() => {
    patientIdsNecesarios.forEach((pid) => cargarNotasPaciente(pid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveIdsNecesarios]);

  const clasificadas = citasAtendidasRecientes
    .map((c) => ({
      cita: c,
      estado: estadoDocumentacionDeCita(
        c.id,
        notasEvolucionPorPaciente[c.patientId as string],
        estadoCargaNotasPorPaciente[c.patientId as string]
      ),
      dias: diasDesde(c.fecha, hoy),
    }))
    .filter((x): x is { cita: (typeof citasAtendidasRecientes)[number]; estado: EstadoDocumentacion; dias: number } =>
      x.estado !== null
    );

  // Una sola atención pendiente abre directo su nota; varias, la lista para elegir cuál.
  const abrirAtenciones = (titulo: string, lista: typeof clasificadas) => {
    const atenciones: AtencionPendiente[] = lista.map((x) => ({
      citaId: x.cita.id,
      patientId: x.cita.patientId as string,
      paciente: x.cita.paciente,
      fecha: x.cita.fecha,
      horaInicio: x.cita.horaInicio,
      tratamientos: x.cita.tratamientos,
      dias: x.dias,
    }));
    if (atenciones.length === 1) {
      irAExpediente(atenciones[0].patientId, "Notas de Evolución y Seguimiento", atenciones[0].citaId);
    } else {
      setListaDocumentacion({ titulo, atenciones });
    }
  };

  const sinNota = clasificadas.filter((x) => x.estado === "sin_nota");
  const borrador = clasificadas.filter((x) => x.estado === "borrador");
  const listaRevision = clasificadas.filter((x) => x.estado === "lista_revision");

  const incidentes = incidentesPendientesDeSeguimiento(notasEvolucionPorPaciente, citas, toIso(hoy));

  const alertas: Alerta[] = [];

  // Primeros pasos de una clínica nueva: van al frente de su prioridad y se quitan solos al completarse.
  if (datosListos && miRol && !pendingInvite) {
    const accionPendiente = {
      consultorio: () => irAPagina("administracion-consultorio"),
      "guia-primer-paciente": () => window.dispatchEvent(new Event(EVENTO_INICIAR_GUIA)),
      "nueva-cita": () => abrirNuevaCitaDesdeInicio(),
    };
    for (const p of primerosPendientes({
      esAdmin: miRol === "admin",
      consultorioCapturado: !!(clinicInfo?.nombre?.trim() && (clinicInfo.telefono?.trim() || clinicInfo.direccion?.trim())),
      hayPacientes: patients.length > 0,
      hayCitas: citas.length > 0,
    })) {
      alertas.push({
        key: p.key,
        emoji: "🚀",
        texto: p.texto,
        prioridad: "alta",
        categoria: "configuracion",
        onClick: accionPendiente[p.accion],
      });
    }
  }

  // Consultorio que apenas empieza (pocos pacientes): se le ofrece que MO se lo deje listo.
  if (datosListos && miRol === "admin" && !pendingInvite && !instalacionPedida && patients.length < 5) {
    alertas.push({
      key: "instalacion-asistida",
      emoji: "🚀",
      texto: "¿Quieres que te dejemos MO listo en 15 minutos? Importamos tus pacientes y revisamos tu agenda, sin costo",
      prioridad: "media",
      categoria: "configuracion",
      onClick: () => setMostrarInstalacion(true),
    });
  }

  // La red de MO Conecta solo funciona si los colegas se pueden encontrar en el directorio.
  if (datosListos && !cargandoConecta && (miRol === "admin" || miRol === "odontologo") && !pendingInvite) {
    if (!perfilPublico) {
      alertas.push({
        key: "conecta-sin-perfil",
        emoji: "🚀",
        texto: "Completa tu perfil de MO Conecta para aparecer en el directorio — así tus colegas te encuentran",
        prioridad: "media",
        categoria: "conecta",
        onClick: () => irAPagina("mo-conecta"),
      });
    } else if (!perfilPublico.activoEnDirectorio) {
      alertas.push({
        key: "conecta-fuera-directorio",
        emoji: "🟡",
        texto: "Tu perfil no aparece en el directorio de MO Conecta — tus colegas no pueden encontrarte",
        prioridad: "baja",
        categoria: "conecta",
        onClick: () => irAPagina("mo-conecta"),
      });
    }
  }

  if (incidentes.length > 0) {
    const primero = incidentes[0];
    alertas.push({
      key: "incidentes-sin-seguimiento",
      emoji: "🔴",
      texto:
        incidentes.length === 1
          ? `${primero.paciente} tuvo un incidente en su atención (${primero.queOcurrio}) y aún no tiene cita de seguimiento${
              primero.seguimientoRequerido ? ` — pendiente: ${primero.seguimientoRequerido}` : ""
            }`
          : `${incidentes.length} pacientes tuvieron un incidente en su atención y aún no tienen cita de seguimiento — el más antiguo, ${primero.paciente}`,
      prioridad: "alta",
      categoria: "documentacion",
      onClick: () => irAExpediente(primero.patientId, "Notas de Evolución y Seguimiento"),
    });
  }

  if (conectaPorAtender > 0) {
    alertas.push({
      key: "conecta",
      emoji: "🔴",
      texto: `${conectaPorAtender} caso(s) de MO Conecta esperan tu respuesta`,
      prioridad: "alta",
      categoria: "conecta",
      onClick: () => irAPagina("mo-conecta"),
    });
  }

  if (compartiendoConcluidos > 0) {
    alertas.push({
      key: "conecta-compartiendo-concluidos",
      emoji: "🔒",
      texto:
        compartiendoConcluidos === 1
          ? "Un caso de MO Conecta ya concluyó pero sigue compartiendo el expediente — apágalo"
          : `${compartiendoConcluidos} casos de MO Conecta ya concluyeron pero siguen compartiendo el expediente — apágalos`,
      prioridad: "media",
      categoria: "conecta",
      onClick: () => irAPagina("mo-conecta"),
    });
  }

  if (novedadesConecta.length > 0) {
    alertas.push({
      key: "conecta-novedades",
      emoji: "🟠",
      texto:
        novedadesConecta.length === 1
          ? `MO Conecta: ${novedadesConecta[0].texto}`
          : `${novedadesConecta.length} novedades en MO Conecta (ej. ${novedadesConecta[0].texto})`,
      prioridad: "media",
      categoria: "conecta",
      onClick: () => irAPagina("mo-conecta"),
    });
  }

  // El ajuste anual de precios nunca se aplica solo: al llegar la fecha que el dueño programó, se le pide su permiso.
  const ajusteDePrecios = miRol === "admin" ? ajustePendiente(configAjustePrecios, null, hoy) : null;
  if (ajusteDePrecios?.tipo === "aprobacion") {
    alertas.push({
      key: "ajuste-precios-anual",
      emoji: "💲",
      texto: `Es momento de tu ajuste anual de precios${
        ajusteDePrecios.porcentaje !== null ? ` (${ajusteDePrecios.porcentaje}%)` : ""
      } — revisa cómo quedarían y apruébalo`,
      prioridad: "media",
      categoria: "financiero",
      onClick: () => irAPagina("administracion-procedimientos"),
    });
  }

  const cashbackPorAprobar = miRol === "admin" ? cashbackMovimientos.filter((m) => m.estado === "pendiente").length : 0;
  if (cashbackPorAprobar > 0) {
    alertas.push({
      key: "cashback-por-aprobar",
      emoji: "💰",
      texto: `${cashbackPorAprobar} movimiento(s) de recompensas esperan tu aprobación`,
      prioridad: "media",
      categoria: "financiero",
      onClick: () => irAPagina("cashback"),
    });
  }

  if (puedeVerFinanzas && saldosArr.length > 0) {
    alertas.push({
      key: "saldo",
      emoji: "🔴",
      texto: `${saldosArr.length} paciente(s) tienen saldo pendiente — ${monto(saldoTotal)}`,
      prioridad: "alta",
      categoria: "financiero",
      onClick: () => irAPagina("reportes-saldos-pendientes"),
    });
  }

  if (puedeVerFinanzas && presupuestosArr.length > 0) {
    alertas.push({
      key: "presupuestos",
      emoji: "🟠",
      texto: `${presupuestosArr.length} presupuesto(s) esperan seguimiento — ${monto(presupuestosTotal)}`,
      prioridad: "media",
      categoria: "financiero",
      onClick: () => irAPagina("reportes-presupuestos"),
    });
  }

  const porFacturar = puedeVerFinanzas ? pagosPendientesDeFacturar(pagosRealizados, facturas, hoy) : [];
  if (porFacturar.length > 0) {
    const masAntiguo = Math.max(...porFacturar.map((p) => p.dias));
    alertas.push({
      key: "por-facturar",
      emoji: "🟡",
      texto: `${porFacturar.length} pago(s) esperan su factura — ${monto(totalDePagos(porFacturar.map((p) => p.registro)))}, el más antiguo ${textoAntiguedad(masAntiguo)}`,
      prioridad: masAntiguo > 20 ? "media" : "baja",
      categoria: "financiero",
      onClick: () => irAPagina("facturacion"),
    });
  }

  if (citasMananaSinConfirmar > 0) {
    alertas.push({
      key: "manana",
      emoji: "🟡",
      texto: `${citasMananaSinConfirmar} paciente(s) de mañana no han confirmado`,
      prioridad: "baja",
      categoria: "agenda",
      onClick: () => irAPagina("agenda"),
    });
  }

  if (gruposLab.vencidos.length > 0) {
    alertas.push({
      key: "lab-vencidos",
      emoji: "🔴",
      texto: `${gruposLab.vencidos.length} trabajo(s) de laboratorio están vencidos`,
      prioridad: "alta",
      categoria: "laboratorio",
      onClick: () => setMostrarLaboratorios(true),
    });
  }

  if (proximosATresDias.length + gruposLab.vencenHoy.length > 0) {
    alertas.push({
      key: "lab-proximos",
      emoji: "🟠",
      texto: `${proximosATresDias.length + gruposLab.vencenHoy.length} trabajo(s) de laboratorio vencen hoy o en los próximos 3 días`,
      prioridad: "media",
      categoria: "laboratorio",
      onClick: () => setMostrarLaboratorios(true),
    });
  }

  if (noAsistieronRecientes > 0) {
    alertas.push({
      key: "no-show",
      emoji: "🟡",
      texto: `${noAsistieronRecientes} paciente(s) no asistieron (${rango.label})`,
      prioridad: "baja",
      categoria: "asistencia",
      onClick: () => irAPagina("reportes-bitacora-citas"),
    });
  }

  if (materialesFaltantes.length > 0) {
    alertas.push({
      key: "materiales",
      emoji: "🟠",
      texto: `${materialesFaltantes.length} material(es) pendientes de comprar`,
      prioridad: "alta",
      categoria: "inventario",
      onClick: () => irAPagina("deposito-dental"),
    });
  }

  const mantenimiento = resumenMantenimiento(equipos, registrosEquipos, hoy);
  const listaNombres = (lista: { nombre: string }[]) =>
    lista.length <= 2 ? lista.map((e) => e.nombre).join(" y ") : `${lista[0].nombre} y ${lista.length - 1} más`;
  if (mantenimiento.conFalla.length > 0) {
    alertas.push({
      key: "equipos-con-falla",
      emoji: "🔴",
      texto:
        mantenimiento.conFalla.length === 1
          ? `${mantenimiento.conFalla[0].nombre} tiene una falla reportada — avisa al ingeniero biomédico`
          : `${mantenimiento.conFalla.length} equipos tienen falla reportada (${listaNombres(mantenimiento.conFalla)})`,
      prioridad: "alta",
      categoria: "inventario",
      onClick: () => irAPagina("mantenimiento-equipos"),
    });
  }
  if (mantenimiento.vencidos.length > 0) {
    alertas.push({
      key: "equipos-mantenimiento-vencido",
      emoji: "🟠",
      texto:
        mantenimiento.vencidos.length === 1
          ? `${mantenimiento.vencidos[0].nombre} ya pasó su fecha de mantenimiento`
          : `${mantenimiento.vencidos.length} equipos ya pasaron su fecha de mantenimiento (${listaNombres(mantenimiento.vencidos)})`,
      prioridad: "media",
      categoria: "inventario",
      onClick: () => irAPagina("mantenimiento-equipos"),
    });
  }
  if (mantenimiento.proximos.length > 0) {
    alertas.push({
      key: "equipos-mantenimiento-proximo",
      emoji: "🟡",
      texto:
        mantenimiento.proximos.length === 1
          ? `${mantenimiento.proximos[0].nombre} necesita mantenimiento en los próximos ${DIAS_AVISO_MANTENIMIENTO} días`
          : `${mantenimiento.proximos.length} equipos necesitan mantenimiento en los próximos ${DIAS_AVISO_MANTENIMIENTO} días (${listaNombres(mantenimiento.proximos)})`,
      prioridad: "baja",
      categoria: "inventario",
      onClick: () => irAPagina("mantenimiento-equipos"),
    });
  }

  if (sinNota.length > 0) {
    const masAntiguaDias = Math.max(...sinNota.map((x) => x.dias));
    alertas.push({
      key: "notas-sin-nota",
      emoji: "🟠",
      texto: `${sinNota.length} atención(es) sin nota de evolución (${rango.label}) — la más antigua ${textoAntiguedad(masAntiguaDias)}`,
      prioridad: prioridadPorAntiguedad(masAntiguaDias),
      categoria: "documentacion",
      onClick: () => abrirAtenciones("Atenciones sin nota de evolución", sinNota),
    });
  }

  if (borrador.length > 0) {
    alertas.push({
      key: "notas-borrador",
      emoji: "🟡",
      texto: `${borrador.length} nota(s) de evolución pendientes de terminar — borrador (${rango.label})`,
      prioridad: "media",
      categoria: "documentacion",
      onClick: () => abrirAtenciones("Notas en borrador", borrador),
    });
  }

  if (listaRevision.length > 0) {
    alertas.push({
      key: "notas-revision",
      emoji: "🟡",
      texto: `${listaRevision.length} nota(s) pendientes de revisión/firma (${rango.label})`,
      prioridad: "media",
      categoria: "documentacion",
      onClick: () => abrirAtenciones("Notas pendientes de revisión o firma", listaRevision),
    });
  }

  const medicosSinFirma = recursos.filter((r) => r.tipo === "medico" && !r.firmaDigitalUrl);
  if (medicosSinFirma.length > 0) {
    alertas.push({
      key: "firma",
      emoji: "🟡",
      texto:
        medicosSinFirma.length === 1
          ? `${medicosSinFirma[0].nombre} todavía no tiene firma digital para las recetas`
          : `${medicosSinFirma.length} médicos todavía no tienen firma digital para las recetas`,
      prioridad: "baja",
      categoria: "perfil",
      onClick: () => irAPagina("administracion-perfil"),
    });
  }

  if (horarioCargado && !horario.confirmado) {
    alertas.push({
      key: "horario",
      emoji: "🟡",
      texto: "Confirma el horario de atención del consultorio",
      prioridad: "baja",
      categoria: "configuracion",
      onClick: () => irAPagina("administracion-consultorio"),
    });
  }

  const alertasOrdenadas = [...alertas].sort((a, b) => ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad]);

  return (
    <div className="rounded-2xl border border-edge/10 bg-surface p-6">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-ink/60">Requieren Atención</h2>
      <p className="mb-4 text-xs text-ink/40">
        Saldos, presupuestos por seguimiento, materiales, laboratorios, firma y horario siempre
        muestran cómo están hoy, aunque cambies el periodo de arriba; inasistencias y notas de
        evolución sí cambian con el periodo. Todavía no avisa de tratamientos sin próxima cita ni
        de controles de ortodoncia atrasados.
      </p>

      {alertasOrdenadas.length === 0 ? (
        <p className="text-sm text-ink/40">Todo al día por ahora. 🎉</p>
      ) : (
        <div className="space-y-2">
          {alertasOrdenadas.map((a) => (
            <button
              key={a.key}
              onClick={a.onClick}
              className="flex w-full items-center gap-3 rounded-lg border border-edge/10 bg-inset px-4 py-3 text-left text-sm text-ink transition-colors hover:border-accent/40 hover:bg-surface2"
            >
              <span className="text-lg leading-none">{a.emoji}</span>
              <span>{a.texto}</span>
            </button>
          ))}
        </div>
      )}

      {mostrarLaboratorios && <LaboratoriosPendientesPanel onClose={() => setMostrarLaboratorios(false)} />}
      {listaDocumentacion && (
        <DocumentacionPendientePanel
          titulo={listaDocumentacion.titulo}
          atenciones={listaDocumentacion.atenciones}
          onClose={() => setListaDocumentacion(null)}
        />
      )}
      {mostrarInstalacion && clinicUid && (
        <SolicitarInstalacionModal
          clinicUid={clinicUid}
          nombreInicial={clinicInfo?.administradorNombre}
          telefonoInicial={clinicInfo?.telefono}
          onClose={() => setMostrarInstalacion(false)}
        />
      )}
    </div>
  );
}
