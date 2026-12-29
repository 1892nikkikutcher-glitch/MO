"use client";

import { anotarPendientesDeEnvio, idsSinConfirmar } from "@/lib/pendientesDeEnvio";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { sedesInicial, type Sede, type SedesConfig } from "@/lib/sedesBloques";
import { balanceInicial, type BalanceConsultorio } from "@/lib/balanceConsultorio";
import { toISODate } from "@/lib/agendaHelpers";
import { avisarCambiosDeCitas } from "@/lib/avisosCliente";
import { generarIdClinica, rutaDatosClinica, usaIdClinicaIndependiente } from "@/lib/clinicaId";
import { marcarCitaAtendidaPorActividad } from "@/lib/citaAtendidaPorActividad";
import { detectarDispositivo, dispositivosConfigInicial, type DispositivosConfig, type NombresDeDispositivos } from "@/lib/dispositivo";
import {
  cashbackConfigInicial,
  normalizarConfigCashback,
  idCashbackGenerado,
  revertirCashbackPorDevolucion,
  saldoCashback,
  sincronizarCashbackConPagos,
  type CashbackConfig,
  type MovimientoCashback,
  type SaldoCashback,
} from "@/lib/cashback";
import { aIncrementos, calcularDeltasFinanzas } from "@/lib/finanzasIncrementos";
import { cargaDeDocumentoConfig, paresDeActualizacion } from "@/lib/escrituraPorDiferencias";
import { siguienteFolioReceta } from "@/lib/foliosEntreDispositivos";
import { useEnLinea } from "@/lib/useEnLinea";
import { agregarTarea, actualizarTarea, conCandadoDeCola, leerCola, obtenerTarea, quitarTarea } from "@/lib/colaSinConexion";
import { type TareaDevolucion, type TareaFoto } from "@/lib/colaSinConexionPuro";
import { procesarCola, type DependenciasProcesador } from "@/lib/procesadorCola";
import { agregarFotoAlExpediente, subirArchivoDeFoto } from "@/lib/fotosExpediente";
import { useColaDeEstaCuenta } from "@/lib/useColaSinConexion";
import {
  calcularDeltasPresupuestos,
  deltaLaboratoriosPendientes,
  deltaPagosCount,
  type DeltasEstadisticas,
} from "@/lib/estadisticasIncrementos";
import {
  ESPERA_ANTES_DE_USAR_RECORDADA_MS,
  guardarMembresiasRecordadas,
  lecturaDeMembresiasEsIncierta,
  leerMembresiasRecordadas,
} from "@/lib/membresiaRecordada";
import { exigirConexion, mensajeSinConexion } from "@/lib/exigirConexion";
import { escribirSinColgarse, escrituraYaConfirmada, type Escritura } from "@/lib/escrituraSinEsperar";
import { enLineaAhora } from "@/lib/useEstadoConexion";
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  getDocsFromServer,
  getDocFromServer,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { construirRegistroAcceso, type RegistroBitacoraAcceso } from "@/lib/bitacoraAcceso";
import { generarCodigoUnion } from "@/lib/unionClinica";
import { confirmarHorarioPuro } from "@/lib/horarioAtencion";
import {
  horarioInicial,
  perfilDoctorInicial,
  elegirColorDisponible,
  identidadDoctorDe,
  type ClinicInfo,
  type ClinicInvite,
  type ClinicMember,
  type MembresiaConClinica,
  type HorarioAtencion,
  type Patient,
  type PerfilDoctor,
  type RolClinica,
  type SavedBudget,
  type Pago,
  type DevolucionPago,
  type Receta,
  type NotaEvolucion,
  type Recurso,
  type SuscripcionPlan,
  type CitaAgenda,
  type CitaEstatus,
  type SolicitudLaboratorio,
  fotosVacias,
  type FotosPaciente,
} from "@/lib/patientData";
import {
  esNotaAdministrativa,
  esNotaV2,
  firmanteParaGuardar,
  notaEvolucionV2Inicial,
  validarNotaParaFirmar,
  type AclaracionNota,
  type DiagnosticoPaciente,
  type EncabezadoNota,
  type ModoCaptura,
  type NotaEvolucionAdministrativa,
  type NotaEvolucionAny,
  type NotaEvolucionV2,
} from "@/lib/notasEvolucion";
import {
  metaConfigInicial,
  finanzasInicial,
  estadisticasInicial,
  fechaPagoAIso,
  type MetaConfig,
  type FinanzasConfig,
  type EstadisticasGlobales,
} from "@/lib/metas";
import { presupuestoGastosInicial, type Gasto, type PresupuestoGastosConfig } from "@/lib/gastos";
import { migrarIdentidadDoctor } from "@/lib/migracionIdentidadDoctor";
import { asegurarMedicoAdministrador } from "@/lib/medicoAdministrador";
import { estamparNuevos } from "@/lib/autoriaRegistros";
import { aplicarMovimientosAPagos, controlesPorError, type PropuestaControl } from "@/lib/controlesPorError";
import { construirFinanzasDesdePagos, deltasParaCompletar, resumenDesalineadoConBitacora, type ResultadoRecalculo } from "@/lib/finanzasRecalculo";
import { PAGOS_REALIZADOS_DESDE } from "@/lib/fondosFinancieros";
import { MENSAJE_ROL_SIN_PERMISO_ELIMINAR, puedeEliminarConRol } from "@/lib/permisosRol";
import {
  archivarYEliminar,
  fijarEliminacionPermitida,
  marcarEntradaRestaurada,
  restaurarDocumentoDePapelera,
  restaurarFotoDePapelera,
  type ResultadoRestauracion,
} from "@/lib/papeleraFirestore";
import { analizarRutaOrigen, construirEntradaPapelera, type EntradaPapelera } from "@/lib/papelera";
import {
  aplicarEstatusConMotivo,
  estatusAdmiteMotivo,
  type MotivoNoAsistencia,
  type OpcionesEstatusCita,
} from "@/lib/noAsistencia";
import { estadoRegulacionInicial, type EstadoRegulacionSanitaria } from "@/lib/regulacionSanitaria";
import { formatosWhatsAppInicial, type FormatosWhatsApp } from "@/lib/formatosWhatsapp";
import { contratoOrtodonciaInicial, type ContratoOrtodonciaConfig } from "@/lib/contratoOrtodoncia";
import { consentimientosConfigInicial, type ConsentimientosConfig } from "@/lib/consentimientosConfig";
import { calcularFechaFin, type MembershipPlan, type PatientMembership, type UsoBeneficio } from "@/lib/membresias";
import type { Lamina } from "@/lib/laminas";
import type { Deposito, ArticuloFaltante, ArticuloCaducidad } from "@/lib/depositoDental";
import type { CentroRadiodiagnostico } from "@/lib/centroRadiodiagnostico";
import type { LaboratorioDental } from "@/lib/laboratorioDental";
import type { PagoEliminado } from "@/lib/pagosEliminados";
import type { PagoRealizado } from "@/lib/pagosRealizados";
import {
  aplicarUnionAPagos,
  planUnion,
  posiblesDuplicados,
  presupuestosDeCitasNoAtendidas,
  type CitaMinima,
  type PosibleDuplicado,
  type PresupuestoDeCitaNoAtendida,
} from "@/lib/saldosFalsos";
import {
  saldosPendientesInicial,
  calcularSaldoPendiente,
  calcularSaldosGlobales,
  saldoGuardadoDifiere,
  type EntradaRecalculo,
  type PagosSinLigar,
  type PropuestaAntiguaPaciente,
  type SaldosPendientesConfig,
} from "@/lib/saldosPendientes";
import {
  completarDevolucion,
  cancelarDevolucionBorrador,
  registrarCorreccionDevolucion,
  type DevolucionInput,
} from "@/lib/devolucionesPago";
import type { EventoDevolucionLog } from "@/lib/devolucionesLog";
import { laboratoriosPendientesInicial, type LaboratoriosPendientesConfig } from "@/lib/laboratoriosPendientes";
import {
  cobradosQueCambian,
  conCobradosAplicados,
  esServicioRealizado,
  presupuestoCobrado,
  presupuestosCreadosDetalleInicial,
  type PresupuestosCreadosDetalleConfig,
} from "@/lib/presupuestosCreadosDetalle";
import {
  presupuestosPendientesDetalleInicial,
  type PresupuestosPendientesDetalleConfig,
} from "@/lib/presupuestosPendientesDetalle";
import type { PresupuestoLogEntry } from "@/lib/presupuestosLog";
import type { OtLogEntry } from "@/lib/otsLog";
import type { RecetaLogEntry } from "@/lib/recetasLog";
import { planificarRenumeracion } from "@/lib/recetasFolios";
import type { EncuestaEnviada } from "@/lib/encuestas";
import type { Pendiente } from "@/lib/pendientes";
import type { Domiciliacion } from "@/lib/domiciliacion";
import type { Promocion, Aseguradora, EmpresaRPBI, Contador } from "@/lib/catalogosVarios";
import type { Equipo, RegistroEquipo, IngenieroBiomedico } from "@/lib/mantenimientoEquipos";
import type { Factura } from "@/lib/facturacion";
import type { PersonalAsistencia, RegistroAsistencia } from "@/lib/asistencia";
import type { Procedimiento } from "@/lib/procedimientos";
import type { ConfigAjustePrecios, RegistroAjustePrecios } from "@/lib/ajustePreciosInflacion";
import { catalogoRecomendado } from "@/lib/catalogoRecomendado";
import { crearProcedimientoDesdeTemplate, idDesdeCodigo } from "@/lib/importarCatalogoRecomendado";
import { catalogoInicial, type MedicamentoCatalogo } from "@/lib/medicamentos";
import { migrarNombresGenericos } from "@/lib/nombresGenericos";
import {
  plantillaInicial,
  conSeccionValoracionDientes,
  respuestasVacias,
  type HistoriaClinicaTemplate,
  type RespuestasHistoriaClinica,
} from "@/lib/historiaClinica";
import type { PlanTratamientoItem, PresupuestoVinculado } from "@/lib/planTratamiento";
import { actualizarFrecuencias, vocabularioNotasInicial, type VocabularioNotas } from "@/lib/vocabularioNotas";
import type { ComparativaRehabilitacion } from "@/lib/comparativaRehabilitacion";
import SelectorClinica from "@/components/SelectorClinica";
import { avisarFalloGuardado, avisarSinClinica } from "@/lib/avisoFalloGuardado";

type Updater<T> = T | ((prev: T) => T);

function resolveUpdater<T>(updater: Updater<T>, prev: T): T {
  return typeof updater === "function" ? (updater as (prev: T) => T)(prev) : updater;
}

/** Guarda lo que cambió en una lista. Un registro NUEVO se escribe completo; uno que ya existía se actualiza SOLO en los
 * campos que este dispositivo cambió. Antes se reescribía el registro entero: si otro dispositivo cambiaba otro campo
 * del mismo registro mientras tanto (la recepción confirma una cita, el consultorio edita su nota), el segundo en guardar
 * regresaba el campo del primero a como lo tenía en memoria. Ver `escrituraPorDiferencias.ts`. */
/** Devuelve si el servidor lo confirmó (sin conexión, la respuesta llega al reconectar). */
function guardarRegistroDeLista<T extends { id: string }>(path: string, before: T | undefined, item: T): Promise<boolean> {
  const ref = doc(db, path, item.id);
  const rutaCompleta = `${path}/${item.id}`;
  const fallo = (err: unknown) => {
    avisarFalloGuardado(rutaCompleta, err);
    return false;
  };
  const completo = () => setDoc(ref, item).then(() => true, fallo);
  if (!before) return completo();
  const pares = paresDeActualizacion(before as unknown as Record<string, unknown>, item as unknown as Record<string, unknown>, deleteField);
  if (pares.length === 0) return Promise.resolve(false);
  const [[primerCampo, primerValor], ...resto] = pares;
  try {
    return updateDoc(ref, new FieldPath(primerCampo), primerValor, ...resto.flatMap(([k, v]) => [new FieldPath(k), v])).then(() => true, (err) => {
      // Otro dispositivo borró el registro mientras este lo editaba: se conserva la edición completa (lo borrado queda en
      // la Papelera), igual que antes de escribir por campos.
      if ((err as { code?: string } | null)?.code === "not-found") return completo();
      return fallo(err);
    });
  } catch (err) {
    return Promise.resolve(fallo(err));
  }
}

function syncFirestoreList<T extends { id: string }>(path: string, prev: T[], next: T[]) {
  const cambios: { antes?: T; despues: T; guardado: Promise<boolean> }[] = [];
  const nextIds = new Set(next.map((n) => n.id));

  next.forEach((item) => {
    const before = prev.find((p) => p.id === item.id);
    if (!before || JSON.stringify(before) !== JSON.stringify(item)) cambios.push({ antes: before, despues: item, guardado: guardarRegistroDeLista(path, before, item) });
  });

  // Lo que ya no está en `next` se elimina de Firestore — pero NUNCA a secas:
  // `archivarYEliminar` guarda antes una copia exacta en la Papelera
  // (users/{clinicUid}/papelera), en el mismo batch que el borrado. Este es
  // el único punto por el que pasa toda eliminación de registros de la app
  // (listas de primer nivel y subcolecciones de paciente), así que cubrirlo
  // aquí cubre todo; ver src/lib/papelera.ts.
  const eliminados = [...new Map(prev.filter((p) => !nextIds.has(p.id)).map((p) => [p.id, p])).values()];
  archivarYEliminar(path, eliminados as unknown as ({ id: string } & Record<string, unknown>)[]);
  return cambios;
}

/** Colección de nivel superior sincronizada en tiempo real con `users/{clinicUid}/<name>`. */
function useFirestoreList<T extends { id: string }>(
  clinicUid: string | null,
  name: string,
  seed?: T[],
  /** Solo para el especialista externo: no puede listar la colección (las reglas solo le abren los casos que se le
   * asignaron), así que se suscribe a cada documento asignado por separado. `null` = la colección completa. */
  soloIds?: string[] | null
) {
  const [items, setItemsState] = useState<T[]>([]);
  const seeded = useRef(false);
  const clavesSoloIds = soloIds ? soloIds.join("|") : null;

  useEffect(() => {
    if (!clinicUid) {
      setItemsState([]);
      return;
    }
    const path = `${rutaDatosClinica(clinicUid)}/${name}`;
    if (soloIds) {
      const porId = new Map<string, T>();
      const desuscribir = soloIds.map((id) =>
        onSnapshot(
          doc(db, path, id),
          (d) => {
            if (d.exists()) porId.set(id, { ...(d.data() as T), id: d.id });
            else porId.delete(id);
            setItemsState([...porId.values()]);
          },
          (err) => console.error(`No se pudo leer ${path}/${id}`, err)
        )
      );
      setItemsState([]);
      return () => desuscribir.forEach((u) => u());
    }
    seeded.current = false;
    // Citas y pagos llevan marca de «Pendiente de enviar»: para saber cuándo quitarla hay que escuchar también los
    // cambios que solo son de confirmación del servidor.
    const tipoMarcado = name === "citas" ? "cita" : name === "pagosRealizados" ? "pago" : null;
    let primera = true;
    const unsub = onSnapshot(collection(db, path), { includeMetadataChanges: tipoMarcado !== null }, (snap) => {
      if (tipoMarcado) {
        anotarPendientesDeEnvio(tipoMarcado, path, idsSinConfirmar(snap.docs));
        // Una foto de pura confirmación no cambia datos: no se vuelve a pintar ni a disparar nada de lo que depende.
        if (!primera && snap.docChanges().length === 0) return;
        primera = false;
      }
      if (snap.empty && seed && seed.length > 0 && !seeded.current) {
        seeded.current = true;
        seed.forEach((item) => {
          setDoc(doc(db, path, item.id), item).catch((err) =>
            console.error(`No se pudo inicializar ${path}/${item.id}`, err)
          );
        });
        return;
      }
      const next = snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      setItemsState(next);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, name, clavesSoloIds]);

  const setItems = (updater: Updater<T[]>) => {
    if (!clinicUid) return;
    const path = `${rutaDatosClinica(clinicUid)}/${name}`;
    if (soloIds) return; // el especialista no escribe la lista de pacientes: solo sus notas, que van por otra ruta
    setItemsState((prev) => {
      const next = resolveUpdater(updater, prev);
      const cambios = syncFirestoreList(path, prev, next);
      if (name === "citas") avisarCambiosDeCitas(clinicUid, cambios as unknown as Parameters<typeof avisarCambiosDeCitas>[1]);
      return next;
    });
  };

  return [items, setItems] as const;
}

/** Documentos de resumen cuyo contenido es un mapa de entradas por paciente/
 * orden/presupuesto que SE QUITAN al resolverse (el paciente liquida su
 * saldo, la orden se recibe...). `setDoc(..., { merge: true })` hace merge
 * profundo de mapas: una entrada que solo se omite del objeto nuevo NUNCA se
 * borra de Firestore — reaparecía al recargar con su saldo viejo, y el
 * reporte seguía mostrando como deudor a quien ya había pagado. Para estos
 * documentos las entradas que desaparecieron se mandan como deleteField(). */
const MAPA_CON_BAJAS: Record<string, string> = {
  saldosPendientes: "porPaciente",
  laboratoriosPendientes: "porOrden",
  presupuestosPendientesDetalle: "porPresupuesto",
  presupuestosCreadosDetalle: "porPresupuesto",
};

/** Documento único sincronizado en tiempo real en `users/{clinicUid}/config/<name>`. */
function useFirestoreDoc<T extends object>(clinicUid: string | null, name: string, defaultValue: T) {
  const [value, setValueState] = useState<T>(defaultValue);
  const [estado, setEstado] = useState<"cargando" | "cargado" | "error">("cargando");
  const seeded = useRef(false);

  useEffect(() => {
    if (!clinicUid) {
      setValueState(defaultValue);
      setEstado("cargando");
      return;
    }
    const path = `${rutaDatosClinica(clinicUid)}/config`;
    seeded.current = false;
    setEstado("cargando");
    const unsub = onSnapshot(
      doc(db, path, name),
      (snap) => {
        if (!snap.exists() && !seeded.current) {
          seeded.current = true;
          setDoc(doc(db, path, name), defaultValue).catch((err) =>
            console.error(`No se pudo inicializar ${path}/${name}`, err)
          );
          setEstado("cargado");
          return;
        }
        if (snap.exists()) setValueState(snap.data() as T);
        setEstado("cargado");
      },
      (error) => {
        console.error(`Error leyendo ${path}/${name}`, error);
        setEstado("error"); // se registra internamente, pero nunca se expone como "cargado"
      }
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, name]);

  const setValue = (updater: Updater<T>) => {
    if (!clinicUid) return;
    const path = `${rutaDatosClinica(clinicUid)}/config`;
    setValueState((prev) => {
      // `prev` puede ser `defaultValue` si esto se llama antes de que
      // termine de cargar la primera respuesta real de Firestore (mismo
      // riesgo que setRespuestasHistoriaClinica) — este hook respalda 14
      // documentos de config distintos (perfilDoctor, horario, metas,
      // finanzas, formatosWhatsapp...), así que `merge: true` aquí protege
      // a todos ellos a la vez contra un guardado que reemplace el
      // documento completo con datos incompletos.
      const next = resolveUpdater(updater, prev);
      // Solo lo que ESTE dispositivo cambió (ver `escrituraPorDiferencias.ts`): mandar el documento completo reescribía
      // también las entradas de otros pacientes con lo que este dispositivo tenía en memoria, y pisaba lo que otro
      // dispositivo acababa de guardar.
      const carga = cargaDeDocumentoConfig(
        name,
        prev as Record<string, unknown>,
        next as Record<string, unknown>,
        MAPA_CON_BAJAS,
        deleteField
      );
      if (carga) {
        setDoc(doc(db, path, name), carga, { merge: true }).catch((err) => avisarFalloGuardado(`${path}/${name}`, err));
      }
      return next;
    });
  };

  return [value, setValue, estado === "cargado"] as const;
}

/** Documento único `clinics/{clinicUid}` — nombre visible de la clínica. */
function useClinicInfo(clinicUid: string | null) {
  const [value, setValueState] = useState<ClinicInfo | null>(null);

  useEffect(() => {
    if (!clinicUid) {
      setValueState(null);
      return;
    }
    const unsub = onSnapshot(doc(db, "clinics", clinicUid), (snap) => {
      if (snap.exists()) setValueState(snap.data() as ClinicInfo);
    });
    return unsub;
  }, [clinicUid]);

  const setValue = (updater: Updater<ClinicInfo>) => {
    if (!clinicUid || !value) return;
    const next = resolveUpdater(updater, value);
    setValueState(next);
    // merge: true por consistencia con el resto de los documentos de
    // config — este ya tenía el guard `!value` que evita el caso más común
    // (guardar antes de cargar), pero mismo defensivo por si acaso.
    setDoc(doc(db, "clinics", clinicUid), next, { merge: true }).catch((err) =>
      avisarFalloGuardado(`clinics/${clinicUid}`, err)
    );
  };

  return [value, setValue] as const;
}

function camposDeMembresia(m: ClinicMember) {
  return {
    clinicUid: m.clinicId,
    rol: m.role,
    // null = sin restricción (ve todos los recursos/calendarios, como el
    // dueño o un colaborador al que nunca se le configuró un límite). Un
    // arreglo (incluso vacío se trata como sin restricción) limita la
    // Agenda/citas a esos recursos únicamente.
    misRecursosVisibles: m.recursosVisibles && m.recursosVisibles.length > 0 ? m.recursosVisibles : null,
    misPermisos: permisosDeMembresia(m),
  };
}

/** Lo que el administrador le dio a esta persona además de su rol. Ausente = comportamiento de siempre: lo clínico
 * se ve y los cobros no. Las reglas de Firestore y Storage aplican lo mismo (aquí solo se ajusta la pantalla). */
export type MisPermisos = {
  /** Casos (ids de paciente) que un especialista externo puede ver. `null` para el resto de los roles. */
  casosAsignados: string[] | null;
  permisoClinico: boolean;
  permisoCobros: boolean;
};
const PERMISOS_POR_DEFECTO: MisPermisos = { casosAsignados: null, permisoClinico: true, permisoCobros: false };
function permisosDeMembresia(m: Pick<ClinicMember, "role" | "casosAsignados" | "permisoClinico" | "permisoCobros">): MisPermisos {
  return {
    casosAsignados: m.role === "especialista" ? (m.casosAsignados ?? []) : null,
    permisoClinico: m.permisoClinico !== false,
    permisoCobros: m.permisoCobros === true,
  };
}

/** Clave de localStorage donde se recuerda la última clínica elegida por
 * este uid, para no volver a preguntar en cada login — solo importa cuando
 * el uid pertenece a más de una clínica a la vez. Envuelto en try/catch:
 * localStorage puede lanzar en navegación privada o con almacenamiento
 * deshabilitado, y eso nunca debe tronar la resolución de sesión. */
function claveClinicaRecordada(authUid: string) {
  return `mo_clinica_activa_${authUid}`;
}
function leerClinicaRecordada(authUid: string): string | null {
  try {
    return localStorage.getItem(claveClinicaRecordada(authUid));
  } catch {
    return null;
  }
}
function guardarClinicaRecordada(authUid: string, clinicId: string) {
  try {
    localStorage.setItem(claveClinicaRecordada(authUid), clinicId);
  } catch {
    // No crítico — si falla, simplemente se vuelve a preguntar la próxima vez.
  }
}

/** Crea la clínica propia de un uid sin ninguna membresía (arquitectura
 * original: la propia cuenta ES la clínica) — extraído de la resolución
 * inicial para poder llamarse también al declinar una invitación pendiente
 * (ver rechazarInvite) sin duplicar los tres pasos. */
/** Creaciones en curso por persona. Con id independiente cada llamada generaría una clínica distinta, y la resolución
 * de sesión puede correr dos veces seguidas (reintentos, modo estricto de React): sin esto una sola persona terminaba con
 * dos clínicas vacías. Mientras una creación sigue en vuelo, las demás esperan y comparten su resultado. */
const creacionesDeClinicaEnCurso = new Map<string, Promise<string>>();

function crearClinicaPropia(authUid: string, authEmail: string): Promise<string> {
  const enCurso = creacionesDeClinicaEnCurso.get(authUid);
  if (enCurso) return enCurso;
  const nueva = crearClinicaPropiaSinGuardia(authUid, authEmail).finally(() => creacionesDeClinicaEnCurso.delete(authUid));
  creacionesDeClinicaEnCurso.set(authUid, nueva);
  return nueva;
}

async function crearClinicaPropiaSinGuardia(authUid: string, authEmail: string): Promise<string> {
  // Con identificador independiente (ver lib/clinicaId.ts) la clínica nace con un id propio, que no es el uid de quien
  // la crea. Antes de crear una nueva se busca si esta persona ya es titular de una (por si la consulta de membresías
  // falló o quedó vacía a medias): así un reintento nunca deja clínicas duplicadas.
  let clinicId = authUid;
  let yaExistia = false;
  if (usaIdClinicaIndependiente()) {
    const propias = await getDocs(query(collection(db, "clinics"), where("ownerId", "==", authUid), limit(1)));
    if (!propias.empty) {
      clinicId = propias.docs[0].id;
      yaExistia = true;
    } else {
      clinicId = generarIdClinica();
    }
  }
  if (!yaExistia) {
    await setDoc(doc(db, "clinics", clinicId), {
      ownerId: authUid,
      nombre: "",
      creadoEl: toISODate(new Date()),
    } satisfies ClinicInfo);
  }
  await setDoc(doc(db, "clinicMembers", `${clinicId}_${authUid}`), {
    clinicId,
    uid: authUid,
    nombre: "",
    correo: authEmail,
    role: "admin",
    status: "active",
  } satisfies ClinicMember);
  // Catálogo recomendado de tratamientos — solo los 20 principales (nunca
  // los servicios complementarios), sin precios, para que el odontólogo los
  // configure a su manera. Ver src/lib/catalogoRecomendado.ts.
  const ahora = new Date().toISOString();
  const batchCatalogo = writeBatch(db);
  catalogoRecomendado.forEach((plantilla) => {
    const id = idDesdeCodigo(plantilla.codigo);
    batchCatalogo.set(doc(db, `${rutaDatosClinica(clinicId)}/procedimientos`, id), {
      id,
      ...crearProcedimientoDesdeTemplate(plantilla, ahora),
    } satisfies Procedimiento);
  });
  await batchCatalogo.commit();
  return clinicId;
}

/**
 * Resuelve a qué clínica(s) pertenece esta sesión:
 * - Reúne TODAS las membresías activas del uid (antes se usaba una sola,
 *   `.find()`, descartando el resto en silencio — eso era exactamente lo
 *   que impedía que un colaborador con varias clínicas pudiera elegir).
 * - Una sola membresía: se aplica directo, sin preguntar (caso de siempre,
 *   sin cambio de comportamiento).
 * - Varias: si ya hay una elegida y recordada (localStorage) para este uid
 *   y sigue vigente, se aplica directo; si no, `necesitaSeleccion` queda en
 *   true y el picker (SelectorClinica) decide, vía seleccionarClinica.
 * - Ninguna: si además hay una invitación pendiente por correo, NO se
 *   autocrea una clínica propia todavía — se espera a que el usuario acepte
 *   o decline esa invitación primero (ver rechazarInvite), para no
 *   regalarle una clínica vacía y desechable a alguien que en realidad solo
 *   estaba por unirse a una real.
 */
function useClinicResolution(authUid: string, authEmail: string) {
  const [clinicUid, setClinicUid] = useState<string | null>(null);
  const [rol, setRol] = useState<RolClinica | null>(null);
  const [misRecursosVisibles, setMisRecursosVisibles] = useState<string[] | null>(null);
  const [misPermisos, setMisPermisos] = useState<MisPermisos>(PERMISOS_POR_DEFECTO);
  const [pendingInvite, setPendingInvite] = useState<ClinicInvite | null>(null);
  const [resolved, setResolved] = useState(false);
  /** Sin conexión y sin nada recordado en este dispositivo: no se puede saber a qué clínica pertenece la sesión. */
  const [esperandoConexion, setEsperandoConexion] = useState(false);
  /** Se abrió con la membresía recordada (no confirmada por el servidor todavía): se revalida al volver la señal. */
  const [provisional, setProvisional] = useState(false);
  const [reintento, setReintento] = useState(0);
  const [membresiasDisponibles, setMembresiasDisponibles] = useState<MembresiaConClinica[]>([]);

  useEffect(() => {
    let cancelled = false;
    let terminado = false;
    // En un reintento (volvió la señal) NO se vuelve a mostrar "Cargando tu clínica…": eso desmontaría la pantalla
    // en la que la persona está trabajando.
    if (reintento === 0) setResolved(false);

    const almacen = typeof localStorage === "undefined" ? null : localStorage;
    const recordadas = leerMembresiasRecordadas(almacen, authUid);

    /** Deja la sesión apuntando a la clínica que corresponda según la lista dada (la confirmada por el servidor, o
     * la recordada cuando no hay forma de confirmarla). */
    const aplicarMembresias = (lista: MembresiaConClinica[], invite: ClinicInvite | null) => {
      setMembresiasDisponibles(lista);
      setPendingInvite(invite);

      if (lista.length === 1) {
        const campos = camposDeMembresia(lista[0]);
        setClinicUid(campos.clinicUid);
        setRol(campos.rol);
        setMisRecursosVisibles(campos.misRecursosVisibles);
        setMisPermisos(campos.misPermisos);
        guardarClinicaRecordada(authUid, campos.clinicUid);
      } else if (lista.length > 1) {
        const recordada = leerClinicaRecordada(authUid);
        const encontrada = recordada ? lista.find((m) => m.clinicId === recordada) : undefined;
        if (encontrada) {
          const campos = camposDeMembresia(encontrada);
          setClinicUid(campos.clinicUid);
          setRol(campos.rol);
          setMisRecursosVisibles(campos.misRecursosVisibles);
          setMisPermisos(campos.misPermisos);
        }
        // Si no hay ninguna recordada válida, clinicUid se queda null —
        // necesitaSeleccion (derivado, abajo) muestra el picker.
      }
      // lista.length === 0 (solo posible con invitePendiente
      // activo): clinicUid se queda null, InvitePrompt decide.
    };

    const abrirConLoRecordado = () => {
      aplicarMembresias(recordadas, null);
      setProvisional(true);
      setEsperandoConexion(false);
      setResolved(true);
    };

    // Si la lectura real tarda (señal mala o sin internet) y hay una membresía recordada, MO abre con ella en vez de
    // dejar la pantalla en "Cargando…"; la lectura real sigue en curso y, cuando llega, la reemplaza.
    const temporizador =
      reintento === 0 && recordadas.length > 0
        ? setTimeout(() => {
            if (!cancelled && !terminado) abrirConLoRecordado();
          }, ESPERA_ANTES_DE_USAR_RECORDADA_MS)
        : undefined;

    (async () => {
      let membresias: ClinicMember[] = [];
      let huboError = false;
      let vacia = true;
      let desdeCache = false;
      try {
        const q = query(
          collection(db, "clinicMembers"),
          where("uid", "==", authUid),
          where("status", "==", "active")
        );
        const snap = await getDocs(q);
        membresias = snap.docs.map((d) => d.data() as ClinicMember);
        vacia = snap.empty;
        desdeCache = snap.metadata.fromCache;
      } catch (err) {
        huboError = true;
        console.error("No se pudieron leer las membresías de clínica", err);
      }

      // Una lectura vacía desde la caché (o con error) NO significa que la persona no tenga clínica: seguir adelante
      // crearía una clínica nueva y vacía (y, sin red, dejaría esa creación en cola para cuando regrese la señal).
      if (lecturaDeMembresiasEsIncierta({ huboError, vacia, desdeCache })) {
        terminado = true;
        if (temporizador) clearTimeout(temporizador);
        if (cancelled) return;
        if (recordadas.length > 0) abrirConLoRecordado();
        else if (reintento === 0) setEsperandoConexion(true);
        return;
      }

      let invitePendiente: ClinicInvite | null = null;
      if (authEmail) {
        try {
          const qInv = query(
            collection(db, "clinicInvites"),
            where("email", "==", authEmail),
            where("status", "==", "pending")
          );
          const snapInv = await getDocs(qInv);
          if (!snapInv.empty) invitePendiente = snapInv.docs[0].data() as ClinicInvite;
        } catch (err) {
          console.error("No se pudieron leer las invitaciones pendientes", err);
        }
      }

      if (membresias.length === 0 && !invitePendiente) {
        try {
          const clinicIdNueva = await crearClinicaPropia(authUid, authEmail);
          membresias = [
            { clinicId: clinicIdNueva, uid: authUid, nombre: "", correo: authEmail, role: "admin", status: "active" },
          ];
        } catch (err) {
          console.error("No se pudo crear la clínica del usuario", err);
        }
      }

      const membresiasConNombre: MembresiaConClinica[] = await Promise.all(
        membresias.map(async (m) => {
          try {
            const snapClinica = await getDoc(doc(db, "clinics", m.clinicId));
            const nombreClinica = snapClinica.exists() ? (snapClinica.data() as ClinicInfo).nombre : "";
            return { ...m, nombreClinica: nombreClinica || "Clínica sin nombre" };
          } catch {
            return { ...m, nombreClinica: "Clínica sin nombre" };
          }
        })
      );

      terminado = true;
      if (temporizador) clearTimeout(temporizador);
      if (cancelled) return;

      // Lo confirmado por el servidor queda como respaldo para abrir sin conexión la próxima vez.
      guardarMembresiasRecordadas(almacen, authUid, membresiasConNombre);
      aplicarMembresias(membresiasConNombre, invitePendiente);
      setProvisional(false);
      setEsperandoConexion(false);
      setResolved(true);
    })();

    return () => {
      cancelled = true;
      if (temporizador) clearTimeout(temporizador);
    };
  }, [authUid, authEmail, reintento]);

  // Al volver la señal, si MO abrió con lo recordado (o seguía esperando), se vuelve a resolver contra el servidor.
  useEffect(() => {
    if (!esperandoConexion && !provisional) return;
    const alConectar = () => setReintento((n) => n + 1);
    window.addEventListener("online", alConectar);
    return () => window.removeEventListener("online", alConectar);
  }, [esperandoConexion, provisional]);

  const reintentarResolucion = () => setReintento((n) => n + 1);

  // Derivado, no estado propio, para que nunca pueda desincronizarse de
  // clinicUid/membresiasDisponibles: solo pide elegir cuando de verdad hay
  // más de una clínica Y todavía ninguna quedó activa.
  const necesitaSeleccion = resolved && clinicUid === null && membresiasDisponibles.length > 1;

  const seleccionarClinica = (clinicId: string) => {
    const m = membresiasDisponibles.find((x) => x.clinicId === clinicId);
    if (!m) return;
    const campos = camposDeMembresia(m);
    setClinicUid(campos.clinicUid);
    setRol(campos.rol);
    setMisRecursosVisibles(campos.misRecursosVisibles);
    setMisPermisos(campos.misPermisos);
    guardarClinicaRecordada(authUid, clinicId);
  };

  const aceptarInvite = async () => {
    if (!pendingInvite) return;
    const memberId = `${pendingInvite.clinicId}_${authUid}`;
    const nuevaMembresia: ClinicMember = {
      clinicId: pendingInvite.clinicId,
      uid: authUid,
      nombre: pendingInvite.nombre,
      correo: pendingInvite.email,
      whatsapp: pendingInvite.whatsapp ?? "",
      role: pendingInvite.role,
      status: "active",
    };
    await setDoc(doc(db, "clinicMembers", memberId), nuevaMembresia satisfies ClinicMember);
    // Constancia de que esta persona aceptó la invitación (la invitó un administrador; las reglas piden que ya sea miembro).
    void setDoc(doc(collection(db, "clinicAccessLog")), {
      ...construirRegistroAcceso({
        clinicId: pendingInvite.clinicId,
        accion: "acepto_invitacion",
        actorUid: authUid,
        actorCorreo: authEmail,
        objetivoUid: authUid,
        objetivoNombre: pendingInvite.nombre,
        objetivoCorreo: pendingInvite.email,
        rolNuevo: pendingInvite.role,
      }),
      en: serverTimestamp(),
    }).catch((err) => console.error("No se pudo registrar la aceptación en la bitácora", err));
    // Todo colaborador que se une queda también dado de alta como recurso
    // (médico) en la Agenda, para que "el personal" y "los recursos de la
    // agenda" sean siempre la misma lista — el uid como id hace esto
    // idempotente si por alguna razón se acepta la invitación más de una vez.
    // Se consultan los colores ya usados para no repetir el de otro recurso.
    const snapRecursos = await getDocs(collection(db, `users/${pendingInvite.clinicId}/recursos`));
    const coloresEnUso = snapRecursos.docs.map((d) => (d.data() as Recurso).color);
    await setDoc(doc(db, `users/${pendingInvite.clinicId}/recursos`, `ruid_${authUid}`), {
      id: `ruid_${authUid}`,
      nombre: pendingInvite.nombre,
      color: elegirColorDisponible(coloresEnUso),
      tipo: "medico",
    } satisfies Recurso);
    await setDoc(
      doc(db, "clinicInvites", `${pendingInvite.clinicId}_${pendingInvite.email}`),
      { ...pendingInvite, status: "claimed" },
      { merge: true }
    );
    const nuevaConNombre: MembresiaConClinica = {
      ...nuevaMembresia,
      nombreClinica: pendingInvite.nombreClinica || "Clínica sin nombre",
    };
    setMembresiasDisponibles((prev) => [...prev.filter((m) => m.clinicId !== nuevaMembresia.clinicId), nuevaConNombre]);
    setClinicUid(nuevaMembresia.clinicId);
    setRol(nuevaMembresia.role);
    setMisRecursosVisibles(null);
    setMisPermisos(permisosDeMembresia(nuevaMembresia));
    guardarClinicaRecordada(authUid, nuevaMembresia.clinicId);
    setPendingInvite(null);
  };

  const rechazarInvite = async () => {
    setPendingInvite(null);
    // Solo si esta invitación era la única razón por la que no se le había
    // creado todavía una clínica propia (cuenta nueva, cero membresías) —
    // al declinar, se le crea ahora (nunca antes, ver comentario arriba de
    // useClinicResolution).
    if (membresiasDisponibles.length === 0) {
      setResolved(false);
      try {
        const clinicIdNueva = await crearClinicaPropia(authUid, authEmail);
        const propia: ClinicMember = {
          clinicId: clinicIdNueva,
          uid: authUid,
          nombre: "",
          correo: authEmail,
          role: "admin",
          status: "active",
        };
        const propiaConNombre: MembresiaConClinica = { ...propia, nombreClinica: "Clínica sin nombre" };
        setMembresiasDisponibles([propiaConNombre]);
        setClinicUid(propia.clinicId);
        setRol(propia.role);
        setMisRecursosVisibles(null);
        setMisPermisos(PERMISOS_POR_DEFECTO);
        guardarClinicaRecordada(authUid, propia.clinicId);
      } catch (err) {
        console.error("No se pudo crear la clínica del usuario", err);
      } finally {
        setResolved(true);
      }
    }
  };

  // Los permisos y los casos asignados se actualizan en vivo: si el administrador le asigna o le quita un caso (o un
  // permiso) a esta persona, la pantalla se ajusta sin volver a iniciar sesión. Las reglas ya lo aplican en cada
  // petición; esto solo evita que la pantalla se quede con lo anterior.
  useEffect(() => {
    if (!clinicUid || !authUid) return;
    return onSnapshot(
      doc(db, "clinicMembers", `${clinicUid}_${authUid}`),
      (d) => {
        if (!d.exists()) return;
        const m = d.data() as ClinicMember;
        if (m.status !== "active") return;
        setMisPermisos(permisosDeMembresia(m));
      },
      () => {}
    );
  }, [clinicUid, authUid]);

  return {
    clinicUid,
    rol,
    misRecursosVisibles,
    misPermisos,
    resolved,
    esperandoConexion,
    reintentarResolucion,
    pendingInvite,
    aceptarInvite,
    rechazarInvite,
    membresiasDisponibles,
    necesitaSeleccion,
    seleccionarClinica,
  };
}

export type NavegacionExpediente = { patientId: string; tab?: string; citaId?: string } | null;

export type NavegacionNuevaCita = { patientId: string; tratamiento: string; fecha?: string; horaInicio?: string; recursoId?: string } | null;

type PatientDataContextValue = {
  clinicUid: string | null;
  /** uid real de Firebase Auth de la sesión actual — distinto de `clinicUid`
   * cuando quien entra es un colaborador (no el dueño) de la clínica. Antes
   * no se exponía (el provider ya lo recibía como prop `uid`, pero
   * `PatientDataContextValue` nunca lo devolvía) — se usa para
   * `firmadoPorUid` al firmar una nota de evolución (ver notasEvolucion.ts). */
  miUid: string;
  userEmail: string;
  patients: Patient[];
  addPatient: (data: { name: string; phone: string; birthDate?: string }) => Patient;
  updatePatient: (patientId: string, data: Partial<Omit<Patient, "id">>) => void;
  importarPacientes: (
    nuevos: Omit<Patient, "id">[],
    onProgreso?: (hechos: number, total: number) => void
  ) => Promise<void>;
  /** Fusiona dos expedientes duplicados en uno solo — ver "Fusionar
   * Expedientes" en Pacientes. `camposPacienteResueltos`/
   * `historiaClinicaResuelta`/`fotosResueltas` ya vienen con los conflictos
   * decididos por quien llama (ver src/lib/fusionExpedientes.ts); esta
   * función solo aplica esos valores y une el resto de las colecciones.
   * Nunca borra el expediente perdedor — lo marca `fusionadoEnId` y lo
   * oculta de `patients` (ver el filtro en el valor expuesto por el
   * provider), pero su información original queda intacta. */
  fusionarPacientes: (params: {
    sobrevivienteId: string;
    perdedorId: string;
    camposPacienteResueltos: Partial<Patient>;
    historiaClinicaResuelta: RespuestasHistoriaClinica;
    fotosResueltas: FotosPaciente;
  }) => void;
  presupuestosPorPaciente: Record<string, SavedBudget[]>;
  setPresupuestosPaciente: (patientId: string, updater: Updater<SavedBudget[]>) => void;
  pagosPorPaciente: Record<string, Pago[]>;
  /** `sinCashback`: el cambio es un movimiento interno (ej. fusionar expedientes), no un cobro nuevo: no genera cashback. */
  setPagosPaciente: (patientId: string, updater: Updater<Pago[]>, opciones?: { sinCashback?: boolean }) => void;
  recetasPorPaciente: Record<string, Receta[]>;
  setRecetasPaciente: (patientId: string, updater: Updater<Receta[]>) => void;
  laboratoriosPorPaciente: Record<string, SolicitudLaboratorio[]>;
  setLaboratoriosPaciente: (patientId: string, updater: Updater<SolicitudLaboratorio[]>) => void;
  /** Variantes de solo-Firestore para editar/eliminar una orden de
   * laboratorio dental sin que el paciente tenga su Expediente cargado en
   * esta sesión — usadas desde Proveedores → Laboratorio Dental →
   * "Órdenes enviadas". */
  obtenerSolicitudLaboratorio: (patientId: string, id: string) => Promise<SolicitudLaboratorio | null>;
  actualizarSolicitudLaboratorioDirecta: (
    patientId: string,
    id: string,
    cambios: Partial<Omit<SolicitudLaboratorio, "id">>
  ) => Promise<void>;
  eliminarSolicitudLaboratorioDirecta: (patientId: string, id: string) => Promise<void>;
  /** v1 (PSOAP crudo) y v2 ("Registrar atención de hoy") conviven como
   * documentos hermanos — ver `esNotaV2` en notasEvolucion.ts para
   * distinguirlos. `setNotasEvolucionPaciente` solo escribe v1 (ver su
   * implementación) — v2 usa métodos dedicados que se agregan en la Fase 1. */
  notasEvolucionPorPaciente: Record<string, NotaEvolucionAny[]>;
  /** cargando/cargado/error por paciente, ver asegurarSuscripcionNotasPaciente. */
  estadoCargaNotasPorPaciente: Record<string, "cargando" | "cargado" | "error">;
  /** Suscribe solo las notas de evolución de un paciente (sin las otras 9
   * colecciones que abre cargarDatosPaciente) — usada por "Requieren
   * Atención" en el Dashboard. */
  cargarNotasPaciente: (patientId: string) => void;
  setNotasEvolucionPaciente: (patientId: string, updater: Updater<NotaEvolucion[]>) => void;
  /** Escrituras dedicadas de notas v2 ("Registrar atención de hoy") — NUNCA
   * usan el diff de array completo de setNotasEvolucionPaciente (ver su
   * comentario). Cada una es un setDoc/updateDoc puntual por id. */
  crearBorradorNota: (patientId: string, nota: NotaEvolucionV2) => Promise<Escritura>;
  /** Pasa a "Atendida" la cita del paciente (la señalada o la de hoy) si sigue vigente. Lo usan solos los pagos nuevos y
   * las notas nuevas; las notas v1 lo llaman desde su pantalla. */
  acreditarAtencionEnCita: (patientId: string, datos?: { fechaISO?: string; citaId?: string | null }) => void;
  guardarBorradorNota: (patientId: string, nota: NotaEvolucionV2) => Promise<Escritura>;
  crearNotaAdministrativa: (patientId: string, nota: NotaEvolucionAdministrativa) => Promise<void>;
  marcarListaParaRevision: (patientId: string, notaId: string) => Promise<void>;
  firmarNota: (patientId: string, nota: NotaEvolucionV2) => Promise<Escritura>;
  agregarAclaracionNota: (
    patientId: string,
    notaId: string,
    aclaracion: { motivo: string; contenido: string }
  ) => Promise<void>;
  /** Catálogo de diagnósticos por paciente (Sección 3 de "Registrar
   * atención de hoy") — reconfirmar uno existente en una nota nueva agrega
   * una entrada nueva (origen "confirmado_de_historial"), nunca reescribe
   * la vieja. */
  diagnosticosPorPaciente: Record<string, DiagnosticoPaciente[]>;
  setDiagnosticosPaciente: (patientId: string, updater: Updater<DiagnosticoPaciente[]>) => void;
  /** Plan de Tratamiento por diagnóstico del odontograma (ver
   * planTratamiento.ts) — la decisión clínica intercalada entre un
   * DiagnosticoOdontograma y un renglón de presupuesto. */
  planTratamientoPorPaciente: Record<string, PlanTratamientoItem[]>;
  setPlanTratamientoPaciente: (patientId: string, updater: Updater<PlanTratamientoItem[]>) => void;
  /** Agrega UNA cotización más a un plan ya existente sin arriesgar pisar
   * una agregada por otra pestaña/usuario mientras tanto — usa
   * arrayUnion() de Firestore (resuelto en el servidor) en vez del patrón
   * general de sincronizar la lista completa desde el estado de React. */
  vincularPresupuestoAPlan: (
    patientId: string,
    planTratamientoItemId: string,
    vinculo: PresupuestoVinculado
  ) => Promise<void>;
  /** Devoluciones de pago por paciente — ver devolucionesPago.ts. Un pago
   * nunca se edita/borra; una devolución es un movimiento nuevo vinculado. */
  devolucionesPorPaciente: Record<string, DevolucionPago[]>;
  /** Bitácora plana de auditoría (mismo patrón que pagosEliminados) —
   * nunca anidada, para poder leerla en Reportes sin recorrer expedientes. */
  devolucionesLog: EventoDevolucionLog[];
  /** Completa una devolución de forma atómica (transacción única: la
   * devolución, su resumen, el delta de corte de caja y el evento de
   * auditoría) y luego intenta reconciliar `saldosPendientes` aparte — ese
   * segundo paso puede fallar sin que la devolución deje de estar
   * completada (nunca se le pide al usuario repetir el movimiento de
   * dinero por eso). */
  registrarDevolucion: (
    devolucionId: string,
    input: DevolucionInput,
    patientName: string
  ) => Promise<{ devolucion: DevolucionPago; saldoSincronizado: boolean }>;
  /** Sin conexión: guarda la devolución en la cola de este dispositivo como PENDIENTE. No mueve saldo ni corte de caja
   * hasta que el servidor la confirma (ver `procesadorCola.ts`); entonces aparece como confirmada en el aviso de arriba. */
  encolarDevolucion: (devolucionId: string, input: DevolucionInput, patientName: string) => Promise<void>;
  /** Solo válido antes de completar — un borrador nunca movió dinero real. */
  cancelarDevolucion: (patientId: string, devolucionId: string) => Promise<void>;
  /** Anota un ajuste posterior a una devolución YA completada — nunca la
   * revierte ni cambia su estado (ver DevolucionPago.correccion). */
  corregirDevolucion: (
    patientId: string,
    devolucionId: string,
    correccion: { motivo: string; montoRegresado?: number }
  ) => Promise<void>;
  /** Vuelve a calcular saldosPendientes de un paciente desde cero (recompute
   * puro e idempotente, seguro de reintentar cualquier número de veces) —
   * expuesto para el botón "Reintentar sincronización" cuando
   * registrarDevolucion devuelve saldoSincronizado: false. */
  reconciliarSaldoPendiente: (patientId: string) => void;
  /** Devuelve un registro de la Papelera a su lugar (ver Papelera.tsx). */
  restaurarDePapelera: (entrada: EntradaPapelera) => Promise<ResultadoRestauracion>;
  /** Elimina un expediente: lo oculta de listas y buscadores y deja una copia en la Papelera para restaurarlo. NO destruye
   * sus citas, pagos, presupuestos, notas ni fotos (la información clínica y financiera se conserva). Solo el administrador;
   * se niega si el paciente tiene citas próximas por atender. */
  eliminarPaciente: (patientId: string) => Promise<ResultadoRestauracion>;
  /** Recalcula los saldos de todos los pacientes desde sus datos reales. */
  recalcularSaldosPendientes: (
    onProgreso?: (hechos: number, total: number) => void
  ) => Promise<{
    pacientes: number;
    conSaldo: number;
    sinLigar: PagosSinLigar[];
    porPaciente: SaldosPendientesConfig["porPaciente"];
    noAtendidas: PresupuestoDeCitaNoAtendida[];
    duplicados: PosibleDuplicado[];
    controles: PropuestaControl[];
    /** Pacientes con propuestas antiguas sin decisión: ya no cuentan como deuda. */
    revision: PropuestaAntiguaPaciente[];
  }>;
  /** true si alguna suma al resumen de cobros no se pudo guardar en esta
   * sesión: los totales por día están cortos y hay que reconstruirlos. */
  resumenCobrosFallo: boolean;
  /** Pesos que se le agregaron al resumen al completarse solo contra los pagos reales (null = no hizo falta o aún no pasa). */
  resumenCompletado: number | null;
  /** Lee los pagos reales de todos los expedientes y arma el resumen de cobros que
   * debería existir, SIN guardar nada: devuelve lo guardado y lo reconstruido para
   * compararlos (ver FondosFinancieros → "Revisar contra los pagos reales"). */
  revisarFinanzasContraPagos: (
    onProgreso?: (hechos: number, total: number) => void
  ) => Promise<ResultadoRecalculo & { actual: FinanzasConfig }>;
  /** Guarda el resumen reconstruido (reemplaza las cifras por fecha del resumen). */
  aplicarFinanzasRecalculadas: (nuevo: FinanzasConfig) => Promise<void>;
  /** Quita (a la Papelera) presupuestos generados por citas que no se atendieron
   * y que nadie ha pagado — corrige saldos inflados. Devuelve cuántos quitó. */
  quitarPresupuestosDeCitasNoAtendidas: (items: PresupuestoDeCitaNoAtendida[]) => Promise<number>;
  /** Une un presupuesto de cita sin pagar con el presupuesto "extra" ya pagado
   * del mismo trabajo: el pago pasa a descontar del de la cita y el duplicado
   * se quita (queda en la Papelera). */
  unirPresupuestoDuplicado: (d: PosibleDuplicado) => Promise<{ ok: boolean; mensaje: string }>;
  /** Corrige un presupuesto de control/mensualidad creado por error: lo quita
   * (a la Papelera) y, si tenía pagos, los pasa antes al presupuesto principal
   * de ortodoncia. Re-valida con los datos reales; el dinero cobrado no cambia. */
  corregirControlPorError: (p: PropuestaControl) => Promise<{ ok: boolean; mensaje: string }>;
  /** Adjunta la firma de recepción (ya subida a Storage) a una devolución
   * completada — no transaccional, nunca sugiere que la devolución falló. */
  agregarFirmaRecepcionDevolucion: (
    patientId: string,
    devolucionId: string,
    pagoOrigenId: string,
    path: string,
    url: string
  ) => Promise<void>;
  /** Comparativas de rehabilitación — cada una compara 2-4 presupuestos ya
   * guardados del mismo paciente (ver "Comparativa de Rehabilitación" en
   * Presupuestos). Solo referencian el id de cada presupuesto, nunca
   * copian sus datos. */
  comparativasPorPaciente: Record<string, ComparativaRehabilitacion[]>;
  setComparativasPaciente: (patientId: string, updater: Updater<ComparativaRehabilitacion[]>) => void;
  membershipPlanes: MembershipPlan[];
  setMembershipPlanes: (updater: Updater<MembershipPlan[]>) => void;
  laminas: Lamina[];
  setLaminas: (updater: Updater<Lamina[]>) => void;
  depositos: Deposito[];
  setDepositos: (updater: Updater<Deposito[]>) => void;
  articulosFaltantes: ArticuloFaltante[];
  setArticulosFaltantes: (updater: Updater<ArticuloFaltante[]>) => void;
  articulosCaducidad: ArticuloCaducidad[];
  setArticulosCaducidad: (updater: Updater<ArticuloCaducidad[]>) => void;
  centrosRadiodiagnostico: CentroRadiodiagnostico[];
  setCentrosRadiodiagnostico: (updater: Updater<CentroRadiodiagnostico[]>) => void;
  laboratoriosDentales: LaboratorioDental[];
  setLaboratoriosDentales: (updater: Updater<LaboratorioDental[]>) => void;
  pagosEliminados: PagoEliminado[];
  setPagosEliminados: (updater: Updater<PagoEliminado[]>) => void;
  pagosRealizados: PagoRealizado[];
  setPagosRealizados: (updater: Updater<PagoRealizado[]>) => void;
  saldosPendientes: SaldosPendientesConfig;
  laboratoriosPendientes: LaboratoriosPendientesConfig;
  presupuestosPendientesDetalle: PresupuestosPendientesDetalleConfig;
  presupuestosCreadosDetalle: PresupuestosCreadosDetalleConfig;
  presupuestosLog: PresupuestoLogEntry[];
  setPresupuestosLog: (updater: Updater<PresupuestoLogEntry[]>) => void;
  otsLog: OtLogEntry[];
  setOtsLog: (updater: Updater<OtLogEntry[]>) => void;
  recetasLog: RecetaLogEntry[];
  setRecetasLog: (updater: Updater<RecetaLogEntry[]>) => void;
  domiciliaciones: Domiciliacion[];
  setDomiciliaciones: (updater: Updater<Domiciliacion[]>) => void;
  encuestas: EncuestaEnviada[];
  setEncuestas: (updater: Updater<EncuestaEnviada[]>) => void;
  pendientes: Pendiente[];
  setPendientes: (updater: Updater<Pendiente[]>) => void;
  promociones: Promocion[];
  setPromociones: (updater: Updater<Promocion[]>) => void;
  aseguradoras: Aseguradora[];
  setAseguradoras: (updater: Updater<Aseguradora[]>) => void;
  empresasRpbi: EmpresaRPBI[];
  setEmpresasRpbi: (updater: Updater<EmpresaRPBI[]>) => void;
  contadores: Contador[];
  setContadores: (updater: Updater<Contador[]>) => void;
  facturas: Factura[];
  setFacturas: (updater: Updater<Factura[]>) => void;
  equipos: Equipo[];
  setEquipos: (updater: Updater<Equipo[]>) => void;
  registrosEquipos: RegistroEquipo[];
  setRegistrosEquipos: (updater: Updater<RegistroEquipo[]>) => void;
  ingenierosBiomedicos: IngenieroBiomedico[];
  setIngenierosBiomedicos: (updater: Updater<IngenieroBiomedico[]>) => void;
  membresiasPorPaciente: Record<string, PatientMembership[]>;
  activarMembresia: (
    patientId: string,
    plan: MembershipPlan,
    datosPago: { medico: string; formaPago: string; facturar: boolean }
  ) => void;
  renovarMembresia: (
    patientId: string,
    membresiaAnterior: PatientMembership,
    datosPago: { medico: string; formaPago: string; facturar: boolean }
  ) => void;
  usarBeneficio: (patientId: string, membresiaId: string, beneficioId: string, profesional: string) => void;
  cancelarMembresia: (patientId: string, membresiaId: string) => void;
  personalAsistencia: PersonalAsistencia[];
  setPersonalAsistencia: (updater: Updater<PersonalAsistencia[]>) => void;
  registrosAsistencia: RegistroAsistencia[];
  marcarAsistencia: (personalId: string, fecha: string, campo: "entrada" | "salida", hora: string | null) => void;
  marcarLlegadaCita: (citaId: string, hora: string | null) => void;
  /** Cambia solo el estatus de una cita — para registrar desde la nota de
   * evolución que el paciente no llegó, canceló o reagendó, sin tener que
   * salir a Agenda a cambiarlo a mano. */
  marcarEstatusCita: (
    citaId: string,
    estatus: CitaEstatus,
    motivo?: MotivoNoAsistencia,
    opciones?: OpcionesEstatusCita
  ) => void;
  procedimientos: Procedimiento[];
  setProcedimientos: (updater: Updater<Procedimiento[]>) => void;
  importarCatalogoProcedimientos: (nuevos: Procedimiento[]) => Promise<void>;
  /** Agrega los tratamientos nuevos de una lista de precios y actualiza el precio al paciente de los que ya existían. */
  importarListaPrecios: (nuevos: Procedimiento[], cambiosPrecio: { id: string; costoPaciente: number }[]) => Promise<void>;
  /** Guarda de un jalón los precios (y costos) nuevos de varios procedimientos. `registro`: el ajuste que se anota como
   * el último (undefined = no tocar lo anotado, null = borrarlo, p. ej. al deshacer un primer ajuste). */
  aplicarAjustePrecios: (
    cambios: { id: string; campos: Partial<Pick<Procedimiento, "costoPaciente" | "precioPromocional" | "costoOdontologo" | "costoInterno">> }[],
    registro?: RegistroAjustePrecios | null
  ) => Promise<void>;
  /** Último ajuste porcentual de precios que se hizo (o null si nunca). */
  leerUltimoAjustePrecios: () => Promise<RegistroAjustePrecios | null>;
  /** Lo que el dueño decidió sobre su aumento anual (porcentaje, aviso anual, fecha). */
  leerConfigAjustePrecios: () => Promise<ConfigAjustePrecios>;
  /** Guarda solo los campos que se pasan (el resto queda como estaba). */
  guardarConfigAjustePrecios: (cambios: Partial<ConfigAjustePrecios>) => Promise<void>;
  /** Ramas del catálogo de procedimientos que creó la clínica (además de las base). */
  leerRamasPropias: () => Promise<string[]>;
  guardarRamasPropias: (propias: string[]) => Promise<void>;
  historiaClinicaTemplate: HistoriaClinicaTemplate;
  setHistoriaClinicaTemplate: (updater: Updater<HistoriaClinicaTemplate>) => void;
  historiaClinicaPorPaciente: Record<string, RespuestasHistoriaClinica>;
  setRespuestasHistoriaClinica: (
    patientId: string,
    updater: Updater<RespuestasHistoriaClinica>
  ) => void;
  fotosPorPaciente: Record<string, FotosPaciente>;
  setFotosPaciente: (patientId: string, updater: Updater<FotosPaciente>) => void;
  consumirSiguienteFolioReceta: () => string;
  /** Deja los folios de la bitácora de recetas en 1, 2, 3… sin repetir (ver `planificarRenumeracion`). */
  renumerarFoliosRecetas: () => Promise<{ total: number; cambiadas: number; repetidasFusionadas: number }>;
  /** Cambia el médico de una receta ya expedida (en el expediente y en la bitácora): su cédula, firma y logo salen del médico nuevo. */
  cambiarMedicoReceta: (receta: { id: string; patientId: string; folio: string }, medicoNuevo: string) => Promise<void>;
  catalogoMedicamentos: MedicamentoCatalogo[];
  setCatalogoMedicamentos: (updater: Updater<MedicamentoCatalogo[]>) => void;
  recursos: Recurso[];
  setRecursos: (updater: Updater<Recurso[]>) => void;
  citas: CitaAgenda[];
  setCitas: (updater: Updater<CitaAgenda[]>) => void;
  gastos: Gasto[];
  setGastos: (updater: Updater<Gasto[]>) => void;
  horario: HorarioAtencion;
  setHorario: (updater: Updater<HorarioAtencion>) => void;
  /** false hasta que llega la primera respuesta real de Firestore — evita
   * que "Requiere Atención" concluya "horario sin confirmar" a partir del
   * default inicial antes de hidratar. */
  horarioCargado: boolean;
  /** Confirmación explícita del horario (no basta con editar un campo, ver
   * editarCampoHorario en horarioAtencion.ts). */
  confirmarHorario: () => void;
  vocabularioNotas: VocabularioNotas;
  /** Aprende las palabras relevantes de una nota de evolución recién
   * guardada — alimenta el autocompletado propio de Notas de Evolución
   * (ver src/lib/vocabularioNotas.ts), compartido por toda la clínica. */
  registrarPalabrasDeNota: (textoNota: string) => void;
  perfilDoctor: PerfilDoctor;
  setPerfilDoctor: (updater: Updater<PerfilDoctor>) => void;
  /** false hasta que llega la primera respuesta real de Firestore — evita
   * el falso "no tiene firma" mientras aún hidrata. */
  perfilDoctorCargado: boolean;
  suscripcion: SuscripcionPlan;
  setSuscripcion: (updater: Updater<SuscripcionPlan>) => void;
  metas: MetaConfig;
  setMetas: (updater: Updater<MetaConfig>) => void;
  /** Sedes (consultorios físicos) de la clínica — solo el administrador las edita (config/*). */
  sedes: Sede[];
  setSedes: (lista: Sede[]) => void;
  /** Balance del consultorio (efectivo, deudas…) para capital de trabajo y endeudamiento; solo el administrador lo edita. */
  balance: BalanceConsultorio;
  setBalance: (balance: BalanceConsultorio) => void;
  /** Programa de cashback: porcentaje, vigencia y si se puede transferir. */
  cashbackConfig: CashbackConfig;
  setCashbackConfig: (config: CashbackConfig) => void;
  /** Quién usa cada tipo de equipo ("iPhone", "Xiaomi"…) para atribuir lo que se captura desde cada uno. */
  nombresDeDispositivos: NombresDeDispositivos;
  setNombresDeDispositivos: (nombres: NombresDeDispositivos) => void;
  /** Todos los movimientos de cashback de la clínica (ganado, usado, transferido), solo para el administrador. */
  cashbackMovimientos: MovimientoCashback[];
  setCashbackMovimientos: (updater: Updater<MovimientoCashback[]>) => void;
  /** Saldo de cashback de un paciente: disponible, por aprobar, por vencer. */
  saldoCashbackDe: (patientId: string) => SaldoCashback;
  presupuestoGastos: PresupuestoGastosConfig;
  setPresupuestoGastos: (updater: Updater<PresupuestoGastosConfig>) => void;
  finanzas: FinanzasConfig;
  estadisticas: EstadisticasGlobales;
  regulacionSanitaria: EstadoRegulacionSanitaria;
  setRegulacionSanitaria: (updater: Updater<EstadoRegulacionSanitaria>) => void;
  formatosWhatsapp: FormatosWhatsApp;
  setFormatosWhatsapp: (updater: Updater<FormatosWhatsApp>) => void;
  contratoOrtodoncia: ContratoOrtodonciaConfig;
  setContratoOrtodoncia: (updater: Updater<ContratoOrtodonciaConfig>) => void;
  consentimientosConfig: ConsentimientosConfig;
  setConsentimientosConfig: (updater: Updater<ConsentimientosConfig>) => void;
  cargarDatosPaciente: (patientId: string) => void;
  navegacionExpediente: NavegacionExpediente;
  irAExpediente: (patientId: string, tab?: string, citaId?: string) => void;
  consumirNavegacionExpediente: () => void;
  navegacionNuevaCita: NavegacionNuevaCita;
  /** Abre la Agenda con una cita nueva ya llenada; `fecha` ("YYYY-MM-DD") y `horaInicio` ("HH:MM") son opcionales
   * (sin ellas se usa el momento actual). */
  sugerirNuevaCita: (patientId: string, tratamiento: string, cuando?: { fecha: string; horaInicio: string }, recursoId?: string) => void;
  consumirNavegacionNuevaCita: () => void;
  solicitudNuevaCitaBlanco: boolean;
  abrirNuevaCitaDesdeInicio: () => void;
  consumirSolicitudNuevaCitaBlanco: () => void;
  /** La Guía del primer paciente está en su paso de la cita: el diálogo de nueva cita muestra su ayuda por campo. */
  guiaEnPasoCita: boolean;
  setGuiaEnPasoCita: (valor: boolean) => void;
  /** El diálogo de nueva cita está abierto (la guía flotante se hace a un lado para no taparlo). */
  dialogoNuevaCitaAbierto: boolean;
  setDialogoNuevaCitaAbierto: (valor: boolean) => void;
  irAPagina: (pageId: string) => void;
  cambiosSinGuardar: string | null;
  setCambiosSinGuardar: (mensaje: string | null) => void;
  /** Ejecuta `accion` de inmediato si no hay cambios sin guardar; si los
   * hay, primero pregunta (con un diálogo propio, no window.confirm) y solo
   * la ejecuta si el usuario confirma salir sin guardar. */
  confirmarSalirSinGuardar: (accion: () => void) => void;
  /** La pantalla con cambios sin guardar registra aquí cómo guardarlos; así el aviso de salida ofrece "Guardar y salir".
   * La función guarda y devuelve null, o devuelve el texto de lo que falta (y entonces no se sale). Pasar null al desmontar. */
  registrarGuardadoParaSalir: (guardar: (() => string | null) | null) => void;
  /** Contexto más específico que activePage para el Asistente flotante —
   * ej. una pestaña del Expediente ("pacientes-Pagos") — para que la ayuda
   * mostrada sea más precisa que solo el nombre de la página. Vuelve a
   * null cuando ese componente se desmonta. */
  ayudaContexto: string | null;
  setAyudaContexto: (contexto: string | null) => void;
  miRol: RolClinica | null;
  /** null = ve todos los recursos/calendarios de la Agenda. Un arreglo
   * limita qué recursos (médicos/unidades) puede ver este colaborador —
   * ver actualizarRecursosVisiblesColaborador. */
  misRecursosVisibles: string[] | null;
  actualizarRecursosVisiblesColaborador: (memberId: string, recursoIds: string[] | null) => Promise<void>;
  puedeVerFinanzas: boolean;
  /** Ver y registrar cobros: el administrador siempre; recepción u otro rol solo si el administrador le dio el permiso
   * de cobros. Corregir o borrar un cobro sigue siendo del administrador. */
  puedeCobrar: boolean;
  /** `false` si el administrador le quitó lo clínico (historia, diagnóstico, plan, notas, recetas, fotos). */
  permisoClinico: boolean;
  /** Casos que puede ver un especialista externo; `null` para el resto de los roles. */
  misCasosAsignados: string[] | null;
  /** Solo un administrador. Reemplaza los casos asignados a un especialista externo (queda en la bitácora). */
  asignarCasosColaborador: (memberId: string, casos: string[]) => Promise<void>;
  /** Solo un administrador. Da o quita el permiso de cobros y/o de lo clínico a una persona del equipo. */
  actualizarPermisosColaborador: (memberId: string, cambios: { permisoCobros?: boolean; permisoClinico?: boolean }) => Promise<void>;
  /** false para el Cirujano dentista: no elimina pacientes, citas, presupuestos, notas ni fotos. */
  puedeEliminar: boolean;
  clinicInfo: ClinicInfo | null;
  setClinicInfo: (updater: Updater<ClinicInfo>) => void;
  pendingInvite: ClinicInvite | null;
  aceptarInvite: () => Promise<void>;
  rechazarInvite: () => void;
  /** Todas las clínicas donde este uid tiene membresía activa — más de una
   * habilita el control "Cambiar de clínica" en el header (ver
   * SelectorClinica). Con una sola, queda como arreglo de un elemento. */
  membresiasDisponibles: MembresiaConClinica[];
  seleccionarClinica: (clinicId: string) => void;
  colaboradoresActivos: ClinicMember[];
  /** Integrantes cuyo acceso se desactivó: ya no entran, pero su registro y su historial se conservan. */
  colaboradoresInactivos: ClinicMember[];
  /** Personas que pidieron unirse con el código de la clínica y esperan aprobación. */
  solicitudesUnion: ClinicMember[];
  /** Bitácora de accesos de esta clínica (solo la ve un administrador), lo más reciente primero. */
  bitacoraAcceso: RegistroBitacoraAcceso[];
  /** ¿Esta sesión es el dueño registrado de la clínica? (puede transferir la administración) */
  esDuenoRegistrado: boolean;
  /** Código general vigente de la clínica (null si no hay). Solo lo ve un administrador. */
  codigoUnion: string | null;
  generarCodigoUnionClinica: () => Promise<string>;
  desactivarCodigoUnionClinica: () => Promise<void>;
  desactivarColaborador: (memberId: string) => Promise<void>;
  reactivarColaborador: (memberId: string) => Promise<void>;
  aprobarSolicitudUnion: (memberId: string, rol: RolClinica) => Promise<void>;
  rechazarSolicitudUnion: (memberId: string) => Promise<void>;
  transferirAdministracion: (nuevoUid: string) => Promise<void>;
  invitacionesPendientes: ClinicInvite[];
  invitarColaborador: (data: { nombre: string; correo: string; whatsapp: string; rol: RolClinica }) => Promise<void>;
  eliminarInvitacion: (inviteId: string) => Promise<void>;
  actualizarWhatsappInvitacion: (inviteId: string, whatsapp: string) => Promise<void>;
  actualizarCorreoInvitacion: (inviteId: string, correo: string) => Promise<void>;
  eliminarColaborador: (memberId: string) => Promise<void>;
  actualizarRolColaborador: (memberId: string, rol: RolClinica) => Promise<void>;
  actualizarWhatsappColaborador: (memberId: string, whatsapp: string) => Promise<void>;
  actualizarNombreColaborador: (memberId: string, nombre: string) => Promise<void>;
  actualizarCorreoColaborador: (memberId: string, correo: string) => Promise<void>;
};

const PatientDataContext = createContext<PatientDataContextValue | null>(null);

export function PatientDataProvider({
  uid,
  userEmail,
  onIrAPagina,
  onLogout,
  children,
}: {
  uid: string;
  userEmail: string;
  onIrAPagina?: (pageId: string) => void;
  /** Solo se usa para la salida de emergencia del selector de clínica
   * forzado (ver necesitaSeleccion abajo) — si un uid no reconoce ninguna
   * de las clínicas listadas, puede cerrar sesión en vez de quedar
   * atrapado eligiendo entre opciones que no son suyas. */
  onLogout?: () => void;
  children: ReactNode;
}) {
  const {
    clinicUid,
    rol,
    misRecursosVisibles,
    misPermisos,
    resolved,
    esperandoConexion,
    reintentarResolucion,
    pendingInvite,
    aceptarInvite,
    rechazarInvite,
    membresiasDisponibles,
    necesitaSeleccion,
    seleccionarClinica,
  } = useClinicResolution(uid, userEmail);
  // Red de seguridad para el Cirujano dentista (ver papeleraFirestore.ts): nada se elimina desde su sesión.
  useEffect(() => {
    fijarEliminacionPermitida(puedeEliminarConRol(rol));
    return () => fijarEliminacionPermitida(true);
  }, [rol]);
  const [clinicInfo, setClinicInfo] = useClinicInfo(clinicUid);

  const [patients, setPatients] = useFirestoreList<Patient>(clinicUid, "pacientes", undefined, misPermisos.casosAsignados);
  const [recursos, setRecursos] = useFirestoreList<Recurso>(clinicUid, "recursos");
  const [citas, setCitas] = useFirestoreList<CitaAgenda>(clinicUid, "citas");
  const [gastos, setGastos] = useFirestoreList<Gasto>(clinicUid, "gastos");
  const [horario, setHorario, horarioCargado] = useFirestoreDoc<HorarioAtencion>(clinicUid, "horario", horarioInicial);
  const [vocabularioNotas, setVocabularioNotas] = useFirestoreDoc<VocabularioNotas>(
    clinicUid,
    "vocabularioNotas",
    vocabularioNotasInicial
  );
  const [perfilDoctor, setPerfilDoctor, perfilDoctorCargado] = useFirestoreDoc<PerfilDoctor>(
    clinicUid,
    "perfilDoctor",
    perfilDoctorInicial
  );
  // Migración de identidad de receta (PerfilDoctor único → Recurso por
  // médico) — una sola vez por clinicUid resuelto, idempotente por campo
  // dentro de la función misma (ver migracionIdentidadDoctor.ts). El ref
  // solo evita repetir la llamada en re-renders de la MISMA sesión; la
  // corrección ante recargas la da la condición de datos, no este ref.
  const migracionIdentidadIntentada = useRef<string | null>(null);
  const migracionIdentidadPromesa = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!clinicUid) return;
    if (migracionIdentidadIntentada.current === clinicUid) return;
    migracionIdentidadIntentada.current = clinicUid;
    migracionIdentidadPromesa.current = migrarIdentidadDoctor(db, clinicUid).catch((err) =>
      console.error("No se pudo migrar la identidad de receta a Recurso", err)
    );
  }, [clinicUid]);
  // El administrador (nombre de Consultorio) también es médico de la Agenda — solo si no hay ninguno todavía.
  // Espera a la migración de arriba para no duplicar al médico que ella crea desde el perfil anterior.
  const nombreAdministrador = clinicInfo?.administradorNombre;
  useEffect(() => {
    if (!clinicUid || rol !== "admin" || !nombreAdministrador?.trim()) return;
    migracionIdentidadPromesa.current
      .then(() => asegurarMedicoAdministrador(db, clinicUid, nombreAdministrador))
      .catch((err) => console.error("No se pudo dar de alta al administrador como médico", err));
  }, [clinicUid, rol, nombreAdministrador]);
  const [suscripcionInicial] = useState<SuscripcionPlan>(() => ({
    planActivo: "prueba",
    pruebaIniciadaEl: toISODate(new Date()),
  }));
  const [suscripcion, setSuscripcion] = useFirestoreDoc<SuscripcionPlan>(
    clinicUid,
    "suscripcion",
    suscripcionInicial
  );
  const [metas, setMetas] = useFirestoreDoc<MetaConfig>(clinicUid, "metas", metaConfigInicial);
  const [sedesConfig, setSedesConfig] = useFirestoreDoc<SedesConfig>(clinicUid, "sedes", sedesInicial);
  const sedes = sedesConfig.lista ?? [];
  const setSedes = (lista: Sede[]) => setSedesConfig({ lista });
  const [balance, setBalanceDoc] = useFirestoreDoc<BalanceConsultorio>(clinicUid, "balance", balanceInicial);
  const setBalance = (b: BalanceConsultorio) => setBalanceDoc(b);
  const [cashbackConfigGuardada, setCashbackConfigDoc] = useFirestoreDoc<CashbackConfig>(clinicUid, "cashback", cashbackConfigInicial);
  const cashbackConfig = normalizarConfigCashback(cashbackConfigGuardada);
  const setCashbackConfig = (c: CashbackConfig) => setCashbackConfigDoc(c);
  const [dispositivosConfig, setDispositivosConfigDoc] = useFirestoreDoc<DispositivosConfig>(clinicUid, "dispositivos", dispositivosConfigInicial);
  const nombresDeDispositivos = dispositivosConfig.nombres ?? {};
  const setNombresDeDispositivos = (nombres: NombresDeDispositivos) => setDispositivosConfigDoc({ nombres });
  const dispositivoActual = useRef<string | undefined>(undefined);
  useEffect(() => {
    detectarDispositivo().then((d) => {
      dispositivoActual.current = d;
    });
  }, []);
  const [cashbackMovimientos, setCashbackMovimientos] = useFirestoreList<MovimientoCashback>(clinicUid, "cashbackMovimientos");
  const saldoCashbackDe = (patientId: string) => saldoCashback(cashbackMovimientos, patientId, cashbackConfig);
  const [presupuestoGastos, setPresupuestoGastos] = useFirestoreDoc<PresupuestoGastosConfig>(
    clinicUid,
    "presupuestoGastos",
    presupuestoGastosInicial
  );
  // Solo de lectura desde aquí: el resumen de cobros ya no se sobreescribe
  // con la copia local, se le mandan incrementos (ver registrarDeltaFinanzas).
  const [finanzas, , finanzasCargadas] = useFirestoreDoc<FinanzasConfig>(clinicUid, "finanzas", finanzasInicial);
  /** Una suma al resumen de cobros que no se pudo guardar. Mientras esté
   * encendida, lo que enseñan Fondos y Corte de Caja está corto respecto de
   * los pagos reales, y la única reparación es reconstruirlo. */
  const [resumenCobrosFallo, setResumenCobrosFallo] = useState(false);
  /** Pesos que el resumen de cobros recibió de golpe al completarse solo contra los pagos reales (ver el efecto de abajo). */
  const [resumenCompletado, setResumenCompletado] = useState<number | null>(null);
  const completandoResumen = useRef(false);
  const [estadisticas] = useFirestoreDoc<EstadisticasGlobales>(
    clinicUid,
    "estadisticas",
    estadisticasInicial
  );
  const [saldosPendientes, setSaldosPendientes] = useFirestoreDoc<SaldosPendientesConfig>(
    clinicUid,
    "saldosPendientes",
    saldosPendientesInicial
  );
  const [laboratoriosPendientes, setLaboratoriosPendientes] = useFirestoreDoc<LaboratoriosPendientesConfig>(
    clinicUid,
    "laboratoriosPendientes",
    laboratoriosPendientesInicial
  );
  const [presupuestosPendientesDetalle, setPresupuestosPendientesDetalle] =
    useFirestoreDoc<PresupuestosPendientesDetalleConfig>(
      clinicUid,
      "presupuestosPendientesDetalle",
      presupuestosPendientesDetalleInicial
    );
  const [presupuestosCreadosDetalle, setPresupuestosCreadosDetalle] =
    useFirestoreDoc<PresupuestosCreadosDetalleConfig>(
      clinicUid,
      "presupuestosCreadosDetalle",
      presupuestosCreadosDetalleInicial
    );
  const [regulacionSanitaria, setRegulacionSanitaria] = useFirestoreDoc<EstadoRegulacionSanitaria>(
    clinicUid,
    "regulacionSanitaria",
    estadoRegulacionInicial
  );
  const [formatosWhatsapp, setFormatosWhatsapp] = useFirestoreDoc<FormatosWhatsApp>(
    clinicUid,
    "formatosWhatsapp",
    formatosWhatsAppInicial
  );
  const [contratoOrtodoncia, setContratoOrtodoncia] = useFirestoreDoc<ContratoOrtodonciaConfig>(
    clinicUid,
    "contratoOrtodoncia",
    contratoOrtodonciaInicial
  );
  const [consentimientosConfig, setConsentimientosConfig] = useFirestoreDoc<ConsentimientosConfig>(
    clinicUid,
    "consentimientosTextos",
    consentimientosConfigInicial
  );
  const [membershipPlanes, setMembershipPlanes] = useFirestoreList<MembershipPlan>(
    clinicUid,
    "membresiaPlanes"
  );
  const [laminas, setLaminas] = useFirestoreList<Lamina>(clinicUid, "laminas");
  const [depositos, setDepositos] = useFirestoreList<Deposito>(clinicUid, "depositosDentales");
  const [articulosFaltantes, setArticulosFaltantes] = useFirestoreList<ArticuloFaltante>(
    clinicUid,
    "articulosFaltantes"
  );
  const [articulosCaducidad, setArticulosCaducidad] = useFirestoreList<ArticuloCaducidad>(
    clinicUid,
    "articulosCaducidad"
  );
  const [centrosRadiodiagnostico, setCentrosRadiodiagnostico] = useFirestoreList<CentroRadiodiagnostico>(
    clinicUid,
    "centrosRadiodiagnostico"
  );
  const [laboratoriosDentales, setLaboratoriosDentales] = useFirestoreList<LaboratorioDental>(
    clinicUid,
    "laboratoriosDentales"
  );
  const [pagosEliminados, setPagosEliminados] = useFirestoreList<PagoEliminado>(
    clinicUid,
    "pagosEliminados"
  );
  const [pagosRealizados, setPagosRealizados] = useFirestoreList<PagoRealizado>(
    clinicUid,
    "pagosRealizados"
  );
  const [presupuestosLog, setPresupuestosLog] = useFirestoreList<PresupuestoLogEntry>(
    clinicUid,
    "presupuestosLog"
  );
  const [otsLog, setOtsLog] = useFirestoreList<OtLogEntry>(clinicUid, "otsLog");
  const [recetasLog, setRecetasLog] = useFirestoreList<RecetaLogEntry>(clinicUid, "recetasLog");
  const [domiciliaciones, setDomiciliaciones] = useFirestoreList<Domiciliacion>(
    clinicUid,
    "domiciliaciones"
  );
  const [encuestas, setEncuestas] = useFirestoreList<EncuestaEnviada>(clinicUid, "encuestas");
  const [pendientes, setPendientes] = useFirestoreList<Pendiente>(clinicUid, "pendientes");
  const [promociones, setPromociones] = useFirestoreList<Promocion>(clinicUid, "promociones");
  const [aseguradoras, setAseguradoras] = useFirestoreList<Aseguradora>(clinicUid, "aseguradoras");
  const [empresasRpbi, setEmpresasRpbi] = useFirestoreList<EmpresaRPBI>(clinicUid, "empresasRpbi");
  const [contadores, setContadores] = useFirestoreList<Contador>(clinicUid, "contadores");
  const [facturas, setFacturas] = useFirestoreList<Factura>(clinicUid, "facturas");
  const [equipos, setEquipos] = useFirestoreList<Equipo>(clinicUid, "equipos");
  const [registrosEquipos, setRegistrosEquipos] = useFirestoreList<RegistroEquipo>(clinicUid, "registrosEquipos");
  const [ingenierosBiomedicos, setIngenierosBiomedicos] = useFirestoreList<IngenieroBiomedico>(clinicUid, "ingenierosBiomedicos");
  const [personalAsistencia, setPersonalAsistencia] = useFirestoreList<PersonalAsistencia>(
    clinicUid,
    "personalAsistencia"
  );
  const [registrosAsistencia, setRegistrosAsistencia] = useFirestoreList<RegistroAsistencia>(
    clinicUid,
    "registrosAsistencia"
  );
  const [procedimientos, setProcedimientos] = useFirestoreList<Procedimiento>(clinicUid, "procedimientos");
  const [historiaClinicaTemplateGuardada, setHistoriaClinicaTemplate, historiaClinicaTemplateCargada] =
    useFirestoreDoc<HistoriaClinicaTemplate>(clinicUid, "historiaClinicaTemplate", plantillaInicial);
  // Plantillas guardadas antes del cuadro por diente: se les agrega esa sección. Todos
  // la ven de inmediato (el cálculo es puro y usa ids fijos); solo el dueño la guarda en
  // Firestore (config/* solo admite escritura de admin), y al guardarla queda marcada
  // como al día para que, si luego la quita, no vuelva a aparecer.
  const historiaClinicaTemplate = useMemo(
    () => conSeccionValoracionDientes(historiaClinicaTemplateGuardada),
    [historiaClinicaTemplateGuardada]
  );
  useEffect(() => {
    if (!clinicUid || rol !== "admin" || !historiaClinicaTemplateCargada) return;
    if (historiaClinicaTemplate === historiaClinicaTemplateGuardada) return;
    setHistoriaClinicaTemplate(historiaClinicaTemplate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, rol, historiaClinicaTemplateCargada, historiaClinicaTemplate, historiaClinicaTemplateGuardada]);
  const [folioReceta, setFolioReceta] = useFirestoreDoc<{ siguiente: number }>(
    clinicUid,
    "folioReceta",
    { siguiente: 1 }
  );
  // Último folio que ESTE dispositivo entregó: dos recetas seguidas antes de que el contador se actualice no repiten.
  const ultimoFolioRecetaConsumido = useRef(0);
  const consumirSiguienteFolioReceta = (): string => {
    // El mayor entre el contador y lo que la bitácora de recetas ya trae de los demás dispositivos (ver
    // `foliosEntreDispositivos.ts`): un dispositivo con el contador atrasado no repite un folio ya usado.
    const folio = siguienteFolioReceta({
      contador: folioReceta.siguiente,
      folios: recetasLog.map((l) => l.folio),
      ultimoConsumido: ultimoFolioRecetaConsumido.current,
    });
    ultimoFolioRecetaConsumido.current = folio;
    if (clinicUid) {
      // El contador avanza con un incremento del servidor, no con "mi copia + 1": dos dispositivos que consumen a la
      // vez suman los dos.
      const ruta = `${rutaDatosClinica(clinicUid)}/config/folioReceta`;
      try {
        setDoc(doc(db, ruta), { siguiente: increment(1) }, { merge: true }).catch((err) => avisarFalloGuardado(ruta, err));
      } catch (err) {
        avisarFalloGuardado(ruta, err);
      }
    }
    return String(folio);
  };
  const renumerarFoliosRecetas = async () => {
    exigirConexion("renumerar los folios", enLineaAhora());
    if (!clinicUid) throw new Error("No hay una clínica activa.");
    // Se leen las recetas directo de Firestore (no del estado en memoria, que solo trae a los pacientes ya abiertos).
    const idsPacientes = [...new Set(recetasLog.map((l) => l.patientId))];
    const porPaciente: Record<string, Receta[]> = {};
    await Promise.all(
      idsPacientes.map(async (pid) => {
        const snap = await getDocsFromServer(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${pid}/recetas`));
        porPaciente[pid] = snap.docs.map((d) => ({ ...(d.data() as Receta), id: d.id }));
      })
    );
    const plan = planificarRenumeracion(recetasLog, porPaciente);
    // Primero las recetas del expediente (por lotes); si algo falla aquí, la bitácora y el contador no se tocan y se puede reintentar.
    for (let i = 0; i < plan.cambios.length; i += 400) {
      const lote = writeBatch(db);
      for (const c of plan.cambios.slice(i, i + 400)) {
        lote.update(doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${c.patientId}/recetas`, c.recetaId), { folio: c.folioNuevo });
      }
      await lote.commit();
    }
    setRecetasLog(plan.bitacora);
    setFolioReceta({ siguiente: plan.siguiente });
    return { total: plan.bitacora.length, cambiadas: plan.cambios.length, repetidasFusionadas: plan.repetidasFusionadas };
  };
  const cambiarMedicoReceta = async (entrada: { id: string; patientId: string; folio: string }, medicoNuevo: string) => {
    exigirConexion("cambiar el médico de una receta", enLineaAhora());
    if (!clinicUid) throw new Error("No hay una clínica activa.");
    const ruta = `${rutaDatosClinica(clinicUid)}/pacientes/${entrada.patientId}/recetas`;
    // Directo de Firestore: el estado en memoria solo trae las recetas de los pacientes ya abiertos.
    const snap = await getDocsFromServer(collection(db, ruta));
    const recetas = snap.docs.map((d) => ({ ...(d.data() as Receta), id: d.id }));
    // Las filas repetidas de la bitácora (mismo folio) apuntan a la receta que quedó en el expediente.
    const receta = recetas.find((r) => r.id === entrada.id) ?? recetas.find((r) => r.folio === entrada.folio);
    if (receta) await updateDoc(doc(db, ruta, receta.id), { medico: medicoNuevo });
    // Si el expediente ya estaba abierto en memoria, se actualiza ahí también (sin reescribir en Firestore).
    setRecetasPorPacienteState((prev) =>
      prev[entrada.patientId]
        ? { ...prev, [entrada.patientId]: prev[entrada.patientId].map((r) => (r.id === receta?.id ? { ...r, medico: medicoNuevo } : r)) }
        : prev
    );
    setRecetasLog((prev) =>
      prev.map((l) => (l.patientId === entrada.patientId && (l.id === entrada.id || l.folio === entrada.folio) ? { ...l, medico: medicoNuevo } : l))
    );
  };
  const [catalogoMedicamentos, setCatalogoMedicamentos] = useFirestoreList<MedicamentoCatalogo>(
    clinicUid,
    "medicamentos",
    catalogoInicial
  );
  // Denominación genérica primero (LGS art. 226, RIS art. 31): pasa a los consultorios que ya tenían el catálogo con la marca
  // adelante ("DALACIN C (Clindamicina)" → "CLINDAMICINA (Dalacin C)"). Solo el administrador puede escribir el catálogo;
  // es idempotente (cuando ya no hay nada que cambiar, no escribe).
  useEffect(() => {
    if (rol !== "admin" || catalogoMedicamentos.length === 0) return;
    const { catalogo, cambios } = migrarNombresGenericos(catalogoMedicamentos);
    if (cambios > 0) setCatalogoMedicamentos(catalogo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, catalogoMedicamentos]);

  const [presupuestosPorPaciente, setPresupuestosPorPacienteState] = useState<
    Record<string, SavedBudget[]>
  >({});
  // Copia SÍNCRONA de los presupuestos: dos guardados en el mismo instante (por ejemplo, registrar un servicio y su
  // pago) deben ver el cambio del primero, no la foto del último render. Se re-sincroniza con el estado en cada render.
  const presupuestosRecientes = useRef<Record<string, SavedBudget[]>>({});
  presupuestosRecientes.current = presupuestosPorPaciente;
  const [pagosPorPaciente, setPagosPorPacienteState] = useState<Record<string, Pago[]>>({});
  const [recetasPorPaciente, setRecetasPorPacienteState] = useState<Record<string, Receta[]>>({});
  const [laboratoriosPorPaciente, setLaboratoriosPorPacienteState] = useState<
    Record<string, SolicitudLaboratorio[]>
  >({});
  const [notasEvolucionPorPaciente, setNotasEvolucionPorPacienteState] = useState<
    Record<string, NotaEvolucionAny[]>
  >({});
  /** cargando/cargado/error por paciente — para que "Requieren Atención"
   * nunca concluya "sin nota" mientras la suscripción aún no responde o
   * falló (ver asegurarSuscripcionNotasPaciente). */
  const [estadoCargaNotasPorPaciente, setEstadoCargaNotasPorPacienteState] = useState<
    Record<string, "cargando" | "cargado" | "error">
  >({});
  const [diagnosticosPorPaciente, setDiagnosticosPorPacienteState] = useState<Record<string, DiagnosticoPaciente[]>>({});
  const [planTratamientoPorPaciente, setPlanTratamientoPorPacienteState] = useState<Record<string, PlanTratamientoItem[]>>({});
  const [devolucionesPorPaciente, setDevolucionesPorPacienteState] = useState<Record<string, DevolucionPago[]>>({});
  // Escrita únicamente dentro de la transacción de completarDevolucion — no
  // necesita un setter propio del contexto, el onSnapshot ya la mantiene
  // sincronizada.
  const [devolucionesLog] = useFirestoreList<EventoDevolucionLog>(clinicUid, "devolucionesLog");
  const [comparativasPorPaciente, setComparativasPorPacienteState] = useState<
    Record<string, ComparativaRehabilitacion[]>
  >({});
  const [membresiasPorPaciente, setMembresiasPorPacienteState] = useState<
    Record<string, PatientMembership[]>
  >({});
  const [historiaClinicaPorPaciente, setHistoriaClinicaPorPacienteState] = useState<
    Record<string, RespuestasHistoriaClinica>
  >({});
  const [fotosPorPaciente, setFotosPorPacienteState] = useState<Record<string, FotosPaciente>>({});
  const subs = useRef<Record<string, Unsubscribe>>({});
  const [navegacionExpediente, setNavegacionExpediente] = useState<NavegacionExpediente>(null);
  const [navegacionNuevaCita, setNavegacionNuevaCita] = useState<NavegacionNuevaCita>(null);
  const [solicitudNuevaCitaBlanco, setSolicitudNuevaCitaBlanco] = useState(false);
  const [guiaEnPasoCita, setGuiaEnPasoCita] = useState(false);
  const [dialogoNuevaCitaAbierto, setDialogoNuevaCitaAbierto] = useState(false);
  // Bandera compartida para pantallas con "Guardar" manual (Historia Clínica,
  // Datos del Paciente): mientras tenga un mensaje, se avisa antes de salir
  // por navegación dentro de la app (irAPagina) o al cerrar/recargar la
  // pestaña — para no perder información como pasó antes.
  const [cambiosSinGuardar, setCambiosSinGuardar] = useState<string | null>(null);
  // Diálogo propio (no window.confirm, que se ve fuera de lugar en la app)
  // para cuando `confirmarSalirSinGuardar` necesita preguntar antes de
  // ejecutar una navegación.
  const [confirmacionSalida, setConfirmacionSalida] = useState<{
    mensaje: string;
    accion: () => void;
  } | null>(null);
  const guardadoParaSalirRef = useRef<(() => string | null) | null>(null);
  const registrarGuardadoParaSalir = (guardar: (() => string | null) | null) => {
    guardadoParaSalirRef.current = guardar;
  };
  const [errorGuardarYSalir, setErrorGuardarYSalir] = useState<string | null>(null);
  const confirmarSalirSinGuardar = (accion: () => void) => {
    setErrorGuardarYSalir(null);
    if (cambiosSinGuardar) {
      setConfirmacionSalida({ mensaje: cambiosSinGuardar, accion });
    } else {
      accion();
    }
  };
  const [ayudaContexto, setAyudaContexto] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!cambiosSinGuardar) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [cambiosSinGuardar]);

  const [miembrosDeLaClinica, setMiembrosDeLaClinica] = useState<ClinicMember[]>([]);
  const [bitacoraAcceso, setBitacoraAcceso] = useState<RegistroBitacoraAcceso[]>([]);
  const [codigoUnion, setCodigoUnion] = useState<string | null>(null);
  const colaboradoresActivos = miembrosDeLaClinica.filter((m) => m.status === "active");
  const colaboradoresInactivos = miembrosDeLaClinica.filter((m) => m.status === "inactivo");
  const solicitudesUnion = miembrosDeLaClinica.filter((m) => m.status === "pendiente");
  const [invitacionesPendientes, setInvitacionesPendientes] = useState<ClinicInvite[]>([]);

  useEffect(() => {
    const map = subs.current;
    return () => {
      Object.values(map).forEach((unsub) => unsub());
    };
  }, []);

  useEffect(() => {
    if (!clinicUid || rol !== "admin") {
      setMiembrosDeLaClinica([]);
      setInvitacionesPendientes([]);
      setBitacoraAcceso([]);
      setCodigoUnion(null);
      return;
    }
    const unsubCodigo = onSnapshot(
      query(collection(db, "clinicCodigos"), where("clinicId", "==", clinicUid), where("activo", "==", true)),
      (snap) => setCodigoUnion(snap.docs[0]?.id ?? null),
      (err) => console.error("No se pudo leer el código de la clínica", err)
    );
    const unsubMembers = onSnapshot(
      query(collection(db, "clinicMembers"), where("clinicId", "==", clinicUid)),
      (snap) => setMiembrosDeLaClinica(snap.docs.map((d) => d.data() as ClinicMember))
    );
    // Sin orderBy a propósito (pediría un índice compuesto): se ordena aquí, lo más reciente primero.
    const unsubBitacora = onSnapshot(
      query(collection(db, "clinicAccessLog"), where("clinicId", "==", clinicUid)),
      (snap) => {
        const filas = snap.docs.map((d) => ({ ...(d.data() as RegistroBitacoraAcceso), id: d.id }));
        const hora = (r: RegistroBitacoraAcceso) => {
          const en = r.en as { toMillis?: () => number } | null | undefined;
          return en?.toMillis ? en.toMillis() : Number.MAX_SAFE_INTEGER; // sin hora = escritura local recién hecha
        };
        setBitacoraAcceso(filas.sort((a, b) => hora(b) - hora(a)).slice(0, 200));
      },
      (err) => console.error("No se pudo leer la bitácora de accesos", err)
    );
    const unsubInvites = onSnapshot(
      query(
        collection(db, "clinicInvites"),
        where("clinicId", "==", clinicUid),
        where("status", "==", "pending")
      ),
      (snap) => setInvitacionesPendientes(snap.docs.map((d) => ({ ...(d.data() as ClinicInvite), id: d.id })))
    );
    return () => {
      unsubMembers();
      unsubInvites();
      unsubBitacora();
      unsubCodigo();
    };
  }, [clinicUid, rol]);

  /** Única responsable de la suscripción a notas de evolución de un
   * paciente — la llaman tanto `cargarDatosPaciente` (Expediente/Agenda,
   * junto con las otras 9 colecciones del paciente) como `cargarNotasPaciente`
   * (Dashboard, que solo necesita esta). Evita el falso negativo de tener
   * dos rutas separadas con la misma guarda `subs.current[key]`: sin
   * importar cuál de las dos se dispare primero, el estado de carga
   * (cargando/cargado/error) siempre queda seteado, nunca se abre una
   * segunda suscripción para el mismo paciente. */
  const asegurarSuscripcionNotasPaciente = (patientId: string) => {
    if (!clinicUid) return;
    const key = `notasEvolucion:${patientId}`;
    if (subs.current[key]) return;
    setEstadoCargaNotasPorPacienteState((prev) => ({ ...prev, [patientId]: "cargando" }));
    const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/notasEvolucion`;
    subs.current[key] = onSnapshot(
      collection(db, path),
      (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as NotaEvolucionAny), id: d.id }));
        setNotasEvolucionPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
        setEstadoCargaNotasPorPacienteState((prev) => ({ ...prev, [patientId]: "cargado" }));
      },
      (error) => {
        console.error(`Error cargando notas de evolución de ${patientId}`, error);
        setEstadoCargaNotasPorPacienteState((prev) => ({ ...prev, [patientId]: "error" }));
      }
    );
  };

  /** Suscribe solo las notas de evolución de un paciente — usada por el
   * Dashboard ("Requieren Atención") para no abrir las otras 9 colecciones
   * que abre `cargarDatosPaciente` y que el Dashboard nunca usa. */
  const cargarNotasPaciente = (patientId: string) => asegurarSuscripcionNotasPaciente(patientId);

  const cargarDatosPaciente = (patientId: string) => {
    if (!clinicUid) return;
    const presupuestosKey = `presupuestos:${patientId}`;
    if (!subs.current[presupuestosKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/presupuestos`;
      subs.current[presupuestosKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as SavedBudget), id: d.id }));
        setPresupuestosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const pagosKey = `pagos:${patientId}`;
    if (!subs.current[pagosKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/pagos`;
      let primera = true;
      subs.current[pagosKey] = onSnapshot(collection(db, path), { includeMetadataChanges: true }, (snap) => {
        anotarPendientesDeEnvio("pago", path, idsSinConfirmar(snap.docs));
        if (!primera && snap.docChanges().length === 0) return;
        primera = false;
        const next = snap.docs.map((d) => ({ ...(d.data() as Pago), id: d.id }));
        setPagosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const recetasKey = `recetas:${patientId}`;
    if (!subs.current[recetasKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/recetas`;
      subs.current[recetasKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as Receta), id: d.id }));
        setRecetasPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const diagnosticosKey = `diagnosticos:${patientId}`;
    if (!subs.current[diagnosticosKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/diagnosticos`;
      subs.current[diagnosticosKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as DiagnosticoPaciente), id: d.id }));
        setDiagnosticosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const planTratamientoKey = `planTratamiento:${patientId}`;
    if (!subs.current[planTratamientoKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/planTratamiento`;
      subs.current[planTratamientoKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as PlanTratamientoItem), id: d.id }));
        setPlanTratamientoPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const devolucionesKey = `devoluciones:${patientId}`;
    if (!subs.current[devolucionesKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/devoluciones`;
      subs.current[devolucionesKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as DevolucionPago), id: d.id }));
        setDevolucionesPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const comparativasKey = `comparativas:${patientId}`;
    if (!subs.current[comparativasKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/comparativas`;
      subs.current[comparativasKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as ComparativaRehabilitacion), id: d.id }));
        setComparativasPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const laboratoriosKey = `laboratorios:${patientId}`;
    if (!subs.current[laboratoriosKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/laboratorios`;
      subs.current[laboratoriosKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as SolicitudLaboratorio), id: d.id }));
        setLaboratoriosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const membresiasKey = `membresias:${patientId}`;
    if (!subs.current[membresiasKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/membresias`;
      subs.current[membresiasKey] = onSnapshot(collection(db, path), (snap) => {
        const next = snap.docs.map((d) => ({ ...(d.data() as PatientMembership), id: d.id }));
        setMembresiasPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    asegurarSuscripcionNotasPaciente(patientId);
    const historiaKey = `historiaClinica:${patientId}`;
    if (!subs.current[historiaKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/historiaClinica`;
      subs.current[historiaKey] = onSnapshot(doc(db, path, "respuestas"), (snap) => {
        const next = snap.exists() ? (snap.data() as RespuestasHistoriaClinica) : respuestasVacias;
        setHistoriaClinicaPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
    const fotosKey = `fotos:${patientId}`;
    if (!subs.current[fotosKey]) {
      const path = `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/fotos`;
      subs.current[fotosKey] = onSnapshot(doc(db, path, "datos"), (snap) => {
        const next = snap.exists() ? (snap.data() as FotosPaciente) : fotosVacias;
        setFotosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
      });
    }
  };

  const addPatient = (data: { name: string; phone: string; birthDate?: string }): Patient => {
    const nuevo: Patient = {
      id: `p${Date.now()}`,
      name: data.name,
      phone: data.phone,
      birthDate: data.birthDate ?? "",
      createdAt: toISODate(new Date()),
    };
    setPatients((prev) => [...prev, nuevo]);
    return nuevo;
  };

  const updatePatient = (patientId: string, data: Partial<Omit<Patient, "id">>) => {
    if (!clinicUid) {
      avisarSinClinica();
      return;
    }
    setPatients((prev) => prev.map((p) => (p.id === patientId ? { ...p, ...data } : p)));
  };

  /** Escribe en bloques de 500 (límite de Firestore por batch) directo a
   * Firestore — la lista local se actualiza sola vía el listener ya activo. */
  const importarPacientes = async (
    nuevos: Omit<Patient, "id">[],
    onProgreso?: (hechos: number, total: number) => void
  ) => {
    exigirConexion("importar pacientes", enLineaAhora());
    if (!clinicUid) return;
    const path = `${rutaDatosClinica(clinicUid)}/pacientes`;
    const tamañoLote = 450;
    let hechos = 0;
    for (let i = 0; i < nuevos.length; i += tamañoLote) {
      const lote = nuevos.slice(i, i + tamañoLote);
      const batch = writeBatch(db);
      lote.forEach((data, idx) => {
        const id = `imp${Date.now()}${i + idx}`;
        batch.set(doc(db, path, id), { id, ...data });
      });
      await batch.commit();
      hechos += lote.length;
      onProgreso?.(hechos, nuevos.length);
    }
  };

  /** Escribe con id determinista (`proc_<codigo>`) para que reimportar el
   * catálogo recomendado nunca duplique — un envío repetido sobrescribe el
   * mismo documento en vez de crear uno nuevo. La lista local se actualiza
   * sola vía el listener ya activo, igual que `importarPacientes`. */
  const importarCatalogoProcedimientos = async (nuevos: Procedimiento[]) => {
    exigirConexion("importar el catálogo", enLineaAhora());
    if (!clinicUid || nuevos.length === 0) return;
    const path = `${rutaDatosClinica(clinicUid)}/procedimientos`;
    const batch = writeBatch(db);
    nuevos.forEach((data) => {
      batch.set(doc(db, path, data.id), data);
    });
    await batch.commit();
  };

  /** Lista de precios importada de un documento: los tratamientos nuevos entran con id propio y, de los que ya existían,
   * solo cambia el precio al paciente (nada más se toca). Se escribe en bloques por el límite de Firestore. */
  const importarListaPrecios = async (nuevos: Procedimiento[], cambiosPrecio: { id: string; costoPaciente: number }[]) => {
    exigirConexion("importar la lista de precios", enLineaAhora());
    if (!clinicUid || (nuevos.length === 0 && cambiosPrecio.length === 0)) return;
    const path = `${rutaDatosClinica(clinicUid)}/procedimientos`;
    const ahoraIso = new Date().toISOString();
    const operaciones: ((batch: ReturnType<typeof writeBatch>) => void)[] = [
      ...nuevos.map((data) => (batch: ReturnType<typeof writeBatch>) => batch.set(doc(db, path, data.id), data)),
      ...cambiosPrecio.map((c) => (batch: ReturnType<typeof writeBatch>) =>
        batch.update(doc(db, path, c.id), { costoPaciente: c.costoPaciente, actualizadoEl: ahoraIso })
      ),
    ];
    const tamañoLote = 450;
    for (let i = 0; i < operaciones.length; i += tamañoLote) {
      const batch = writeBatch(db);
      operaciones.slice(i, i + tamañoLote).forEach((op) => op(batch));
      await batch.commit();
    }
  };

  const aplicarAjustePrecios: PatientDataContextValue["aplicarAjustePrecios"] = async (cambios, registro) => {
    exigirConexion("cambiar los precios", enLineaAhora());
    if (!clinicUid) return;
    const path = `${rutaDatosClinica(clinicUid)}/procedimientos`;
    const ahoraIso = new Date().toISOString();
    const tamañoLote = 450;
    for (let i = 0; i < cambios.length; i += tamañoLote) {
      const batch = writeBatch(db);
      cambios.slice(i, i + tamañoLote).forEach((c) => batch.update(doc(db, path, c.id), { ...c.campos, actualizadoEl: ahoraIso }));
      await batch.commit();
    }
    const refRegistro = doc(db, `${rutaDatosClinica(clinicUid)}/config/ajustePrecios`);
    if (registro === null) await deleteDoc(refRegistro);
    else if (registro) await setDoc(refRegistro, registro);
  };

  const leerUltimoAjustePrecios = async (): Promise<RegistroAjustePrecios | null> => {
    if (!clinicUid) return null;
    try {
      const snap = await getDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/ajustePrecios`));
      return snap.exists() ? (snap.data() as RegistroAjustePrecios) : null;
    } catch {
      return null;
    }
  };

  const leerConfigAjustePrecios = async (): Promise<ConfigAjustePrecios> => {
    if (!clinicUid) return {};
    try {
      const snap = await getDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/ajustePreciosConfig`));
      if (!snap.exists()) return {};
      const d = snap.data() as ConfigAjustePrecios;
      const pct = Number(d.porcentajeAnual);
      return {
        ...(Number.isFinite(pct) && pct > 0 ? { porcentajeAnual: pct } : {}),
        ...(d.automatico ? { automatico: true } : {}),
        ...(d.proximoAjuste ? { proximoAjuste: d.proximoAjuste } : {}),
        ...(d.posponerHasta ? { posponerHasta: d.posponerHasta } : {}),
      };
    } catch {
      return {};
    }
  };

  const guardarConfigAjustePrecios = async (cambios: Partial<ConfigAjustePrecios>) => {
    if (!clinicUid) return;
    await escribirSinColgarse(setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/ajustePreciosConfig`), cambios, { merge: true }), enLineaAhora());
  };

  /** Ramas del catálogo que la clínica creó (por ejemplo «Prevención»); se guardan aparte para que existan aunque estén vacías. */
  const leerRamasPropias = async (): Promise<string[]> => {
    if (!clinicUid) return [];
    try {
      const snap = await getDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/ramasCatalogo`));
      const lista = snap.exists() ? (snap.data() as { propias?: unknown }).propias : [];
      return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
    } catch {
      return [];
    }
  };

  const guardarRamasPropias = async (propias: string[]) => {
    if (!clinicUid) return;
    await escribirSinColgarse(setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/ramasCatalogo`), { propias }), enLineaAhora());
  };

  const irAExpediente =(patientId: string, tab?: string, citaId?: string) => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      setNavegacionExpediente({ patientId, tab, citaId });
      onIrAPagina?.("pacientes");
    });
  };

  const consumirNavegacionExpediente = () => setNavegacionExpediente(null);

  const sugerirNuevaCita = (patientId: string, tratamiento: string, cuando?: { fecha: string; horaInicio: string }, recursoId?: string) => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      setNavegacionNuevaCita({ patientId, tratamiento, ...(cuando ?? {}), ...(recursoId ? { recursoId } : {}) });
      onIrAPagina?.("agenda");
    });
  };

  const consumirNavegacionNuevaCita = () => setNavegacionNuevaCita(null);

  const abrirNuevaCitaDesdeInicio = () => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      setSolicitudNuevaCitaBlanco(true);
      onIrAPagina?.("agenda");
    });
  };

  const consumirSolicitudNuevaCitaBlanco = () => setSolicitudNuevaCitaBlanco(false);

  const irAPagina = (pageId: string) => {
    confirmarSalirSinGuardar(() => {
      setCambiosSinGuardar(null);
      onIrAPagina?.(pageId);
    });
  };

  /** Suma un cambio a `config/estadisticas` como incremento atómico del
   * servidor (ver `estadisticasIncrementos.ts`): no importa qué copia del
   * documento tenga este dispositivo, ni si hay internet en este momento —
   * Firestore lo suma sobre lo que de verdad hay guardado. El Inicio se
   * actualiza solo con el onSnapshot que ya escucha el documento. */
  const sumarAEstadisticas = (deltas: DeltasEstadisticas | null) => {
    if (!clinicUid || !deltas) return;
    const ruta = `${rutaDatosClinica(clinicUid)}/config/estadisticas`;
    try {
      setDoc(doc(db, ruta), aIncrementos(deltas as Record<string, unknown>, increment), { merge: true }).catch((err) =>
        avisarFalloGuardado(ruta, err)
      );
    } catch (err) {
      avisarFalloGuardado(ruta, err);
    }
  };

  /** Refleja en `config/estadisticas` el total presupuestado y el conteo por
   * mes (alta, edición o baja de un presupuesto) para que los KPIs "Saldo
   * Pendiente" y "Presupuestos del Mes" del Dashboard sean reales sin
   * depender de tener cada expediente de paciente cargado — mismo patrón que
   * `registrarDeltaFinanzas` usa para los pagos. */
  const registrarDeltaPresupuestos = (prevArr: SavedBudget[], next: SavedBudget[]) => {
    sumarAEstadisticas(calcularDeltasPresupuestos(prevArr, next));
  };

  /** Refleja en `config/presupuestosPendientesDetalle` cada presupuesto sin
   * resolver (estado pendiente o sin marcar) con su paciente y folio, para
   * la alerta clicable "presupuestos esperan seguimiento" de Requieren
   * Atención — mismo patrón incremental que `registrarLaboratoriosPendientes`.
   * Se quita del mapa el presupuesto que se marca Aceptado/Rechazado/
   * Expirado, o que se elimina. */
  const registrarPresupuestosPendientesDetalle = (
    patientId: string,
    prevArr: SavedBudget[],
    next: SavedBudget[]
  ) => {
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const prevIds = new Set(prevArr.map((p) => p.id));
    const nextIds = new Set(next.map((p) => p.id));
    const cambiaron = next.filter((p) => {
      const antes = prevArr.find((a) => a.id === p.id);
      return !antes || JSON.stringify(antes) !== JSON.stringify(p);
    });
    const eliminados = [...prevIds].filter((id) => !nextIds.has(id));
    if (cambiaron.length === 0 && eliminados.length === 0) return;
    setPresupuestosPendientesDetalle((prev) => {
      const porPresupuesto = { ...prev.porPresupuesto };
      cambiaron.forEach((p) => {
        const estado = p.estado ?? "pendiente";
        if (estado !== "pendiente") {
          delete porPresupuesto[p.id];
        } else {
          porPresupuesto[p.id] = {
            id: p.id,
            patientId,
            patientName,
            folio: p.folio,
            total: p.total,
            fecha: p.fecha,
            actualizadoEn: new Date().toISOString(),
          };
        }
      });
      eliminados.forEach((id) => delete porPresupuesto[id]);
      return { porPresupuesto };
    });
  };

  /** Refleja en `config/presupuestosCreadosDetalle` todo presupuesto creado
   * o editado, con su paciente y folio — mismo patrón incremental que
   * `registrarPresupuestosPendientesDetalle`, pero sin lógica de `estado`:
   * la entrada trackea "fue creado", no "está pendiente", así que nunca se
   * quita por un cambio de estado, solo si el presupuesto se elimina.
   * Habilita el detalle clicable de "Presupuestado (periodo)" / "Valor
   * Presupuestado (histórico)" en el Dashboard. */
  const registrarPresupuestosCreadosDetalle = (
    patientId: string,
    prevArr: SavedBudget[],
    next: SavedBudget[]
  ) => {
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const prevIds = new Set(prevArr.map((p) => p.id));
    const nextIds = new Set(next.map((p) => p.id));
    const cambiaron = next.filter((p) => {
      const antes = prevArr.find((a) => a.id === p.id);
      return !antes || JSON.stringify(antes) !== JSON.stringify(p);
    });
    const eliminados = [...prevIds].filter((id) => !nextIds.has(id));
    if (cambiaron.length === 0 && eliminados.length === 0) return;
    // Si ya se cobró por completo deja de contar como "presupuestado". Con los pagos del paciente sin cargar no se sabe: se
    // conserva la marca que ya tenía.
    const pagosDelPaciente = pagosPorPaciente[patientId];
    const devolucionesDelPaciente = devolucionesPorPaciente[patientId] ?? [];
    setPresupuestosCreadosDetalle((prev) => {
      const porPresupuesto = { ...prev.porPresupuesto };
      cambiaron.forEach((p) => {
        const cobrado = esServicioRealizado(p.id)
          ? undefined
          : pagosDelPaciente
            ? presupuestoCobrado(p, pagosDelPaciente, devolucionesDelPaciente)
            : prev.porPresupuesto[p.id]?.cobrado;
        porPresupuesto[p.id] = {
          id: p.id,
          patientId,
          patientName,
          folio: p.folio,
          total: p.total,
          fecha: fechaPagoAIso(p.fecha) ?? p.fecha,
          ...(cobrado === undefined ? {} : { cobrado }),
        };
      });
      eliminados.forEach((id) => delete porPresupuesto[id]);
      return { porPresupuesto };
    });
  };

  /** Refleja en `config/saldosPendientes` cuánto debe cada paciente (mismo
   * patrón incremental que el resto de los rollups) para poder listarlos en
   * Reportes → Saldos Pendientes sin tener que cargar los 1006 expedientes.
   * Se quita del mapa al paciente que ya no debe nada, para que el reporte
   * solo muestre saldos reales. */
  const registrarSaldoPendiente = (
    patientId: string,
    presupuestos: SavedBudget[],
    pagos: Pago[],
    devoluciones: DevolucionPago[] = []
  ) => {
    const { totalPresupuestado, totalPagado, saldo } = calcularSaldoPendiente(presupuestos, pagos, devoluciones);
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    setSaldosPendientes((prev) => {
      const porPaciente = { ...prev.porPaciente };
      if (saldo <= 0) {
        delete porPaciente[patientId];
      } else {
        porPaciente[patientId] = {
          patientId,
          patientName,
          totalPresupuestado,
          totalPagado,
          actualizadoEn: new Date().toISOString(),
        };
      }
      return { porPaciente };
    });
  };

  /** Agrega a `presupuestosLog` (Reportes → Presupuestos) cada presupuesto
   * nuevo — es una bitácora de creación, no un espejo en vivo de ediciones o
   * borrados posteriores. */
  const registrarLogPresupuestos = (patientId: string, prevArr: SavedBudget[], next: SavedBudget[]) => {
    const prevIds = new Set(prevArr.map((p) => p.id));
    const nuevos = next.filter((p) => !prevIds.has(p.id));
    if (nuevos.length === 0) return;
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const entradas: PresupuestoLogEntry[] = nuevos.map((p) => ({
      id: p.id,
      patientId,
      patientName,
      folio: p.folio,
      fecha: p.fecha,
      medico: p.medico,
      total: p.total,
      procedimientos: p.items.map((i) => i.procedure),
      creadoEn: new Date().toISOString(),
      ...(p.creadoPorEmail ? { creadoPorEmail: p.creadoPorEmail } : {}),
      ...(p.creadoDesde ? { creadoDesde: p.creadoDesde } : {}),
    }));
    setPresupuestosLog((prev) => [...entradas, ...prev]);
  };

  /** id de LineItem -> etiqueta/folio vigentes — mismo criterio que
   * `tratamientosDeDisponibles` (note || procedure, folio del presupuesto). */
  const mapaTratamientoPorId = (presupuestos: SavedBudget[]) => {
    const mapa: Record<string, { label: string; folio: string }> = {};
    presupuestos.forEach((p) => {
      p.items.forEach((item) => {
        mapa[item.id] = { label: item.note || item.procedure, folio: p.folio };
      });
    });
    return mapa;
  };

  /** Un pago guarda una COPIA de la etiqueta/folio del tratamiento al
   * momento de crearse o reasignarse (Pagos.tsx) — si después se edita el
   * nombre/nota o el folio de ese tratamiento en Presupuestos, esa copia se
   * queda obsoleta y Pagos sigue mostrando el nombre viejo, que es
   * exactamente la confusión reportada. Aquí se refresca esa copia en
   * cuanto cambia; el monto pagado NUNCA se toca — es historial real de lo
   * cobrado, independiente de si el precio del tratamiento cambió después. */
  const sincronizarEtiquetasPagos = (patientId: string, prevPres: SavedBudget[], nextPres: SavedBudget[]) => {
    const mapaAnterior = mapaTratamientoPorId(prevPres);
    const mapaNuevo = mapaTratamientoPorId(nextPres);
    const cambios: Record<string, { label: string; folio: string }> = {};
    Object.entries(mapaNuevo).forEach(([id, actual]) => {
      const anterior = mapaAnterior[id];
      if (anterior && (anterior.label !== actual.label || anterior.folio !== actual.folio)) {
        cambios[id] = actual;
      }
    });
    if (Object.keys(cambios).length === 0) return;

    let huboCambio = false;
    const pagosActualizados = (pagosPorPaciente[patientId] ?? []).map((pago) => {
      let lineasCambiaron = false;
      const lineas = pago.lineas.map((linea) => {
        const cambio = linea.tratamientoId ? cambios[linea.tratamientoId] : undefined;
        if (!cambio) return linea;
        lineasCambiaron = true;
        return { ...linea, label: cambio.label, folio: cambio.folio };
      });
      if (!lineasCambiaron) return pago;
      huboCambio = true;
      return { ...pago, lineas };
    });

    if (huboCambio) setPagosPaciente(patientId, () => pagosActualizados);
  };

  const setPresupuestosPaciente = (patientId: string, updater: Updater<SavedBudget[]>) => {
    if (!clinicUid) return;
    const prevArr = presupuestosRecientes.current[patientId] ?? [];
    // Todo presupuesto NUEVO queda marcado con quién lo creó y cuándo (antes no
    // se guardaba y era imposible saber qué colaborador lo capturó).
    const next = estamparNuevos(prevArr, resolveUpdater(updater, prevArr), { uid, email: userEmail, dispositivo: dispositivoActual.current }, new Date().toISOString());
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/presupuestos`, prevArr, next);
    registrarDeltaPresupuestos(prevArr, next);
    registrarPresupuestosPendientesDetalle(patientId, prevArr, next);
    registrarPresupuestosCreadosDetalle(patientId, prevArr, next);
    registrarSaldoPendiente(patientId, next, pagosPorPaciente[patientId] ?? [], devolucionesPorPaciente[patientId] ?? []);
    registrarLogPresupuestos(patientId, prevArr, next);
    presupuestosRecientes.current = { ...presupuestosRecientes.current, [patientId]: next };
    setPresupuestosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
    sincronizarEtiquetasPagos(patientId, prevArr, next);
  };

  /** Suma este movimiento de pagos al resumen de cobros (`config/finanzas`),
   * de donde salen el Corte de Caja, Fondos · Regla de Sobres y el KPI de
   * Metas, sin depender de tener cada expediente de paciente cargado.
   *
   * LA SUMA LA HACE EL SERVIDOR, NO ESTE NAVEGADOR
   *
   * Antes se guardaba la cifra final: esta pestaña tomaba la copia del
   * resumen que tenía en memoria, le sumaba el pago y escribía el resultado.
   * Dos aparatos cobrando el mismo día —la recepción y el consultorio, o dos
   * pestañas abiertas— calculan sobre bases distintas, y el segundo en
   * guardar borraba lo del primero: el pago seguía en el expediente, con su
   * recibo, pero el total del día ya no lo contaba. Lo mismo si el documento
   * todavía no terminaba de cargar, porque entonces la base era cero.
   *
   * Ahora solo se manda cuánto cambia, como incremento atómico, y Firestore
   * lo suma sobre lo que de verdad hay guardado. El resumen que se ve en
   * pantalla se actualiza solo: el onSnapshot que ya escucha el documento
   * recibe el valor nuevo, también mientras la escritura sigue en cola por
   * falta de internet. */
  const registrarDeltaFinanzas = (prevArr: Pago[], next: Pago[]) => {
    if (!clinicUid) return;
    const deltas = calcularDeltasFinanzas(prevArr, next);
    if (!deltas) return; // editar la firma o la factura no mueve ninguna cifra
    const fallo = (err: unknown) => {
      // Esto solo iba a la consola: el pago quedaba guardado, el total del
      // día se quedaba corto y nada en pantalla lo decía. La bandera no se
      // apaga sola — se apaga al reconstruir el resumen contra los pagos
      // reales, que es lo único que de verdad lo repara.
      console.error("No se pudo sumar el pago al resumen de cobros", err);
      setResumenCobrosFallo(true);
    };
    try {
      // El try no sobra: Firestore valida el documento ANTES de devolver la
      // promesa y avienta la excepción en el acto (ej. un nombre de campo
      // vacío), así que un .catch() solo no la atrapa. Y lo que viene
      // después de esta función —estadísticas, saldo pendiente, cashback y
      // la lista en pantalla— se quedaba sin correr.
      setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/finanzas`), aIncrementos(deltas, increment), {
        merge: true,
      }).catch(fallo);
    } catch (err) {
      fallo(err);
    }
  };

  /** Un pago o una nota de evolución son constancia de que el paciente fue atendido: su cita (la que la nota señala o, si
   * no, la de ese día) pasa sola a "Atendida". No toca citas canceladas, reagendadas, de inasistencia ni futuras. */
  const acreditarAtencionEnCita = (patientId: string, datos?: { fechaISO?: string; citaId?: string | null }) => {
    const hoyISO = toISODate(new Date());
    setCitas((prev) => marcarCitaAtendidaPorActividad(prev, { patientId, fechaISO: datos?.fechaISO ?? hoyISO, citaId: datos?.citaId }, hoyISO));
  };

  /** OJO: prevArr/next y los efectos secundarios (Firestore + delta de
   * finanzas) se calculan aquí afuera, no dentro del updater de
   * setPagosPorPacienteState — en React 18 Strict Mode (solo en desarrollo)
   * los updaters funcionales se invocan dos veces, y como el delta de
   * finanzas es acumulativo (no una sobreescritura idempotente como
   * syncFirestoreList), duplicarlo inflaría el ingreso registrado. */
  const setPagosPaciente = (patientId: string, updater: Updater<Pago[]>, opciones?: { sinCashback?: boolean }) => {
    if (!clinicUid) return;
    const prevArr = pagosPorPaciente[patientId] ?? [];
    // Un pago NUNCA crea presupuestos por su cuenta. Si cobra un servicio nuevo, quien cobra lo registra de forma
    // explícita (ver AgregarPagoDialog → crearServicioRealizado) y el pago ya viene ligado a ese servicio.
    const next = resolveUpdater(updater, prevArr);
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/pagos`, prevArr, next);
    registrarDeltaFinanzas(prevArr, next);
    // Un pago nuevo de hoy acredita la atención: la cita de hoy del paciente pasa sola a "Atendida".
    const idsPrevios = new Set(prevArr.map((p) => p.id));
    const hoyIso = toISODate(new Date());
    if (next.some((p) => !idsPrevios.has(p.id) && fechaPagoAIso(p.fecha) === hoyIso)) acreditarAtencionEnCita(patientId);
    sumarAEstadisticas(deltaPagosCount(next.length - prevArr.length));
    registrarSaldoPendiente(patientId, presupuestosRecientes.current[patientId] ?? [], next, devolucionesPorPaciente[patientId] ?? []);
    // Un pago nuevo (o borrado) puede dejar un presupuesto cobrado por completo, o volver a abrirlo: se actualiza su marca en
    // el detalle de Presupuestado. Solo se escribe si algo cambia.
    const presupuestosDelPaciente = presupuestosRecientes.current[patientId];
    if (presupuestosDelPaciente) {
      const cambios = cobradosQueCambian(
        presupuestosCreadosDetalle.porPresupuesto,
        presupuestosDelPaciente,
        next,
        devolucionesPorPaciente[patientId] ?? []
      );
      if (Object.keys(cambios).length > 0) setPresupuestosCreadosDetalle((prev) => conCobradosAplicados(prev, cambios));
    }
    if (!opciones?.sinCashback) {
      const nombrePaciente = patients.find((p) => p.id === patientId)?.name ?? "";
      const ahoraIso = new Date().toISOString();
      setCashbackMovimientos((prevMovs) => sincronizarCashbackConPagos(prevMovs, patientId, nombrePaciente, prevArr, next, cashbackConfig, ahoraIso));
    }
    setPagosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  /** Agrega a `recetasLog` (tabla al final de Recetas) cada receta nueva —
   * bitácora de creación, mismo patrón que `presupuestosLog`/`otsLog`. */
  const registrarLogRecetas = (patientId: string, prevArr: Receta[], next: Receta[]) => {
    const prevIds = new Set(prevArr.map((r) => r.id));
    const nuevas = next.filter((r) => !prevIds.has(r.id));
    if (nuevas.length === 0) return;
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const entradas: RecetaLogEntry[] = nuevas.map((r) => ({
      id: r.id,
      patientId,
      patientName,
      folio: r.folio,
      fecha: r.fecha,
      medico: r.medico,
      medicamentos: r.medicamentos.map((m) => m.nombre),
      creadoEn: new Date().toISOString(),
    }));
    setRecetasLog((prev) => [...entradas, ...prev]);
  };

  const setRecetasPaciente = (patientId: string, updater: Updater<Receta[]>) => {
    if (!clinicUid) return;
    const prevArr = recetasPorPaciente[patientId] ?? [];
    const next = resolveUpdater(updater, prevArr);
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/recetas`, prevArr, next);
    registrarLogRecetas(patientId, prevArr, next);
    setRecetasPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  const setDiagnosticosPaciente = (patientId: string, updater: Updater<DiagnosticoPaciente[]>) => {
    if (!clinicUid) return;
    const prevArr = diagnosticosPorPaciente[patientId] ?? [];
    const next = resolveUpdater(updater, prevArr);
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/diagnosticos`, prevArr, next);
    setDiagnosticosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  const setPlanTratamientoPaciente = (patientId: string, updater: Updater<PlanTratamientoItem[]>) => {
    if (!clinicUid) return;
    const prevArr = planTratamientoPorPaciente[patientId] ?? [];
    const next = resolveUpdater(updater, prevArr);
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/planTratamiento`, prevArr, next);
    setPlanTratamientoPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  /** Agrega una cotización a un plan ya existente vía arrayUnion() —
   * resuelto en el servidor, así que dos cotizaciones casi simultáneas del
   * mismo plan (dos pestañas) nunca se pisan entre sí, a diferencia del
   * patrón general de arriba (que sobrescribe la lista completa desde un
   * array de React y sí podría perder una adición concurrente). No pasa
   * por el estado local — el onSnapshot ya suscrito lo recoge solo. */
  const vincularPresupuestoAPlan = async (
    patientId: string,
    planTratamientoItemId: string,
    vinculo: PresupuestoVinculado
  ) => {
    if (!clinicUid) return;
    const ref = doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/planTratamiento/${planTratamientoItemId}`);
    await updateDoc(ref, { presupuestosVinculados: arrayUnion(vinculo) });
  };

  /** Recompute completo (no delta) de saldosPendientes de un paciente —
   * puro e idempotente, seguro de reintentar cualquier número de veces sin
   * corromper nada. Usado tanto tras registrar una devolución como por el
   * botón manual "Reintentar sincronización" si el primer intento falló. */
  const reconciliarSaldoPendiente = (patientId: string) => {
    registrarSaldoPendiente(
      patientId,
      presupuestosPorPaciente[patientId] ?? [],
      pagosPorPaciente[patientId] ?? [],
      devolucionesPorPaciente[patientId] ?? []
    );
  };

  /** Autocorrección del saldo entre dispositivos. Si dos dispositivos cobran al mismo paciente casi a la vez (o uno
   * trabajó sin internet), cada uno guarda el saldo que calculó con lo que alcanzó a ver y el último deja la cifra de
   * quien no vio el cobro del otro. Aquí, con los tres listados del paciente ya completos (solo el administrador los
   * lee todos), se compara el saldo guardado contra el real y, si difiere, se corrige. Es determinista: todos los
   * dispositivos llegan a la misma cifra, así que no hay vaivén. Solo con internet, para no escribir con datos viejos
   * de la memoria del dispositivo. */
  const enLineaParaSaldos = useEnLinea();
  useEffect(() => {
    if (!clinicUid || rol !== "admin" || !enLineaParaSaldos) return;
    const espera = setTimeout(() => {
      for (const patientId of Object.keys(pagosPorPaciente)) {
        if (!(patientId in presupuestosPorPaciente) || !(patientId in devolucionesPorPaciente)) continue;
        const paciente = patients.find((p) => p.id === patientId);
        if (!paciente || paciente.fusionadoEnId) continue;
        const calculado = calcularSaldoPendiente(
          presupuestosPorPaciente[patientId],
          pagosPorPaciente[patientId],
          devolucionesPorPaciente[patientId]
        );
        if (saldoGuardadoDifiere(saldosPendientes.porPaciente?.[patientId], calculado)) {
          registrarSaldoPendiente(patientId, presupuestosPorPaciente[patientId], pagosPorPaciente[patientId], devolucionesPorPaciente[patientId]);
        }
      }
    }, 2500);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, rol, enLineaParaSaldos, pagosPorPaciente, presupuestosPorPaciente, devolucionesPorPaciente, saldosPendientes]);

  /** Recalcula desde cero los saldos de TODOS los pacientes leyendo sus
   * presupuestos, pagos y devoluciones reales de Firestore (no el resumen
   * incremental, que puede haberse desfasado), y reemplaza por completo
   * `config/saldosPendientes`. Además devuelve qué pacientes tienen pagos sin
   * ligar a un tratamiento (el dinero entró pero el saldo no baja). */
  const recalcularSaldosPendientes = async (onProgreso?: (hechos: number, total: number) => void) => {
    exigirConexion("recalcular los saldos", enLineaAhora());
    if (!clinicUid) throw new Error("Sin clínica activa.");
    const lista = patients.filter((p) => !p.fusionadoEnId);
    const entradas: EntradaRecalculo[] = [];
    let hechos = 0;
    const base = `${rutaDatosClinica(clinicUid)}/pacientes`;
    const leer = async <T,>(ruta: string) =>
      (await getDocsFromServer(collection(db, ruta))).docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    const concurrencia = 8;
    for (let i = 0; i < lista.length; i += concurrencia) {
      const grupo = lista.slice(i, i + concurrencia);
      const leidos = await Promise.all(
        grupo.map(async (p) => {
          const [presupuestos, pagos, devoluciones] = await Promise.all([
            leer<SavedBudget>(`${base}/${p.id}/presupuestos`),
            leer<Pago>(`${base}/${p.id}/pagos`),
            leer<DevolucionPago>(`${base}/${p.id}/devoluciones`),
          ]);
          return { patientId: p.id, patientName: p.name, presupuestos, pagos, devoluciones };
        })
      );
      entradas.push(...leidos);
      hechos += grupo.length;
      onProgreso?.(hechos, lista.length);
    }
    const { porPaciente, sinLigar, revision } = calcularSaldosGlobales(entradas, new Date().toISOString());
    // Sin merge: reemplaza el documento completo (también quita lo obsoleto).
    await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/saldosPendientes`), { porPaciente });
    // Saldos "falsos": con los mismos datos ya leídos, se detectan los
    // presupuestos de citas que nunca se atendieron y los duplicados.
    const citasPorId = new Map<string, CitaMinima>(citas.map((c) => [c.id, c]));
    const noAtendidas = entradas.flatMap((e) =>
      presupuestosDeCitasNoAtendidas({ patientId: e.patientId, patientName: e.patientName, presupuestos: e.presupuestos, pagos: e.pagos }, citasPorId)
    );
    const duplicados = entradas.flatMap((e) =>
      posiblesDuplicados({ patientId: e.patientId, patientName: e.patientName, presupuestos: e.presupuestos, pagos: e.pagos }, citasPorId)
    );
    const controles = entradas.flatMap((e) =>
      controlesPorError({ patientId: e.patientId, patientName: e.patientName, presupuestos: e.presupuestos, pagos: e.pagos })
    );
    return { pacientes: lista.length, conSaldo: Object.keys(porPaciente).length, sinLigar, porPaciente, noAtendidas, duplicados, controles, revision };
  };

  /** Devuelve un registro de la Papelera a su lugar. Los que arrastran
   * totales en otras partes (presupuestos, pagos, órdenes de laboratorio) se
   * restauran con las mismas funciones que los dan de alta normalmente, usando
   * las listas REALES de Firestore del paciente (no el estado local, que puede
   * no tenerlo cargado), para que Finanzas, Saldos y Pendientes queden bien. */
  const eliminarPaciente = async (patientId: string): Promise<ResultadoRestauracion> => {
    if (!enLineaAhora()) return { ok: false, mensaje: mensajeSinConexion("eliminar un expediente") };
    if (!clinicUid) return { ok: false, mensaje: "No hay una clínica activa." };
    if (!puedeEliminarConRol(rol)) return { ok: false, mensaje: MENSAJE_ROL_SIN_PERMISO_ELIMINAR };
    const paciente = patients.find((p) => p.id === patientId);
    if (!paciente) return { ok: false, mensaje: "No se encontró ese expediente." };
    const hoy = toISODate(new Date());
    const proximas = citas.filter(
      (c) => c.patientId === patientId && c.fecha >= hoy && !["Cancelada", "Reagendada", "Atendida", "No Asistió"].includes(c.estatus)
    ).length;
    if (proximas > 0) {
      return {
        ok: false,
        mensaje: `Este paciente tiene ${proximas} cita${proximas === 1 ? "" : "s"} próxima${proximas === 1 ? "" : "s"} en la agenda. Cancélala${proximas === 1 ? "" : "s"} o muévela${proximas === 1 ? "" : "s"} antes de eliminar el expediente.`,
      };
    }
    const ahora = new Date();
    const construida = construirEntradaPapelera({
      ruta: `${rutaDatosClinica(clinicUid)}/pacientes`,
      item: { ...paciente } as unknown as { id: string } & Record<string, unknown>,
      usuario: { uid: auth.currentUser?.uid ?? "", email: userEmail },
      ahora,
    });
    if (!construida) return { ok: false, mensaje: "No se pudo preparar la copia para la Papelera." };
    try {
      // Primero la copia en la Papelera: sin ella no se oculta nada (nunca se pierde un expediente por un fallo a medias).
      await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/papelera`, construida.id), construida.entrada);
    } catch (err) {
      console.error("No se pudo guardar el expediente en la Papelera", err);
      return { ok: false, mensaje: "No se pudo guardar la copia en la Papelera, así que el expediente no se eliminó. Revisa tu conexión o avisa al administrador." };
    }
    setPatients((prev) => prev.map((p) => (p.id === patientId ? { ...p, eliminadoEl: ahora.toISOString(), eliminadoPorEmail: userEmail } : p)));
    return { ok: true, mensaje: "Expediente eliminado. Se puede restaurar desde la Papelera." };
  };

  const restaurarDePapelera = async (entrada: EntradaPapelera): Promise<ResultadoRestauracion> => {
    if (!enLineaAhora()) return { ok: false, mensaje: mensajeSinConexion("restaurar desde la Papelera") };
    if (!clinicUid) return { ok: false, mensaje: "No hay una clínica activa." };
    const origen = analizarRutaOrigen(entrada.rutaOrigen);
    if (!origen || origen.clinicUid !== clinicUid) return { ok: false, mensaje: "Este registro pertenece a otra clínica." };
    if (entrada.restauradoEl) return { ok: false, mensaje: "Este registro ya se restauró." };
    const pid = origen.pacienteId;
    const yaExiste: ResultadoRestauracion = {
      ok: false,
      mensaje: "Ya existe un registro con el mismo identificador en su lugar de origen; no se restauró para no pisarlo.",
    };
    const ok: ResultadoRestauracion = { ok: true, mensaje: "Registro restaurado." };
    const item = { ...entrada.datos, id: entrada.docId };
    const refItem = doc(db, entrada.rutaOrigen, entrada.docId);
    const leerLista = async <T,>(sub: string) =>
      (await getDocsFromServer(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${pid}/${sub}`))).docs.map((d) => ({
        ...(d.data() as T),
        id: d.id,
      }));
    try {
      let r: ResultadoRestauracion;
      if (entrada.tipo === "fotos") {
        r = await restaurarFotoDePapelera(entrada);
      } else if (pid && entrada.tipo === "presupuestos") {
        const prevArr = await leerLista<SavedBudget>("presupuestos");
        if (prevArr.some((p) => p.id === entrada.docId)) {
          r = yaExiste;
        } else {
          const [pagos, devoluciones] = await Promise.all([leerLista<Pago>("pagos"), leerLista<DevolucionPago>("devoluciones")]);
          const nuevo = item as unknown as SavedBudget;
          const next = [nuevo, ...prevArr];
          await setDoc(refItem, nuevo);
          registrarDeltaPresupuestos(prevArr, next);
          registrarPresupuestosPendientesDetalle(pid, prevArr, next);
          registrarPresupuestosCreadosDetalle(pid, prevArr, next);
          registrarSaldoPendiente(pid, next, pagos, devoluciones);
          if (!presupuestosLog.some((l) => l.id === entrada.docId)) registrarLogPresupuestos(pid, prevArr, next);
          r = ok;
        }
      } else if (pid && entrada.tipo === "pagos") {
        const prevArr = await leerLista<Pago>("pagos");
        if (prevArr.some((p) => p.id === entrada.docId)) {
          r = yaExiste;
        } else {
          const [presupuestos, devoluciones] = await Promise.all([
            leerLista<SavedBudget>("presupuestos"),
            leerLista<DevolucionPago>("devoluciones"),
          ]);
          const nuevo = item as unknown as Pago;
          const next = [nuevo, ...prevArr];
          await setDoc(refItem, nuevo);
          registrarDeltaFinanzas(prevArr, next);
          sumarAEstadisticas(deltaPagosCount(1));
          registrarSaldoPendiente(pid, presupuestos, next, devoluciones);
          r = ok;
        }
      } else if (pid && entrada.tipo === "laboratorios") {
        const prevArr = await leerLista<SolicitudLaboratorio>("laboratorios");
        if (prevArr.some((p) => p.id === entrada.docId)) {
          r = yaExiste;
        } else {
          const nuevo = item as unknown as SolicitudLaboratorio;
          await setDoc(refItem, nuevo);
          aplicarCambiosLaboratorios(pid, prevArr, [nuevo, ...prevArr]);
          r = ok;
        }
      } else if (!pid && entrada.tipo === "pacientes") {
        // El expediente nunca se borró: solo se ocultó. Restaurar es quitarle la marca (con todo lo suyo intacto).
        const existente = patients.find((p) => p.id === entrada.docId);
        if (existente && !existente.eliminadoEl) {
          r = { ok: false, mensaje: "Este expediente ya está activo." };
        } else if (existente) {
          setPatients((prev) =>
            prev.map((p) => {
              if (p.id !== entrada.docId) return p;
              const { eliminadoEl: _eliminadoEl, eliminadoPorEmail: _eliminadoPor, ...resto } = p;
              void _eliminadoEl;
              void _eliminadoPor;
              return resto;
            })
          );
          r = { ok: true, mensaje: "El expediente volvió a la lista de pacientes." };
        } else {
          // Expediente con documento borrado de verdad (versiones anteriores): se vuelve a escribir tal cual.
          r = await restaurarDocumentoDePapelera(entrada);
        }
      } else if (pid && entrada.tipo === "recetas") {
        r = await restaurarDocumentoDePapelera(entrada);
        if (r.ok && !recetasLog.some((l) => l.id === entrada.docId)) {
          const prevArr = (await leerLista<Receta>("recetas")).filter((x) => x.id !== entrada.docId);
          registrarLogRecetas(pid, prevArr, [item as unknown as Receta, ...prevArr]);
        }
      } else {
        r = await restaurarDocumentoDePapelera(entrada);
      }
      // Solo se marca como restaurada si de verdad volvió a su lugar.
      if (r.ok) await marcarEntradaRestaurada(clinicUid, entrada.id, userEmail);
      return r;
    } catch (err) {
      console.error("No se pudo restaurar desde la Papelera", err);
      return { ok: false, mensaje: "No se pudo restaurar. Revisa tu conexión e intenta de nuevo." };
    }
  };

  /** Lee una subcolección del paciente directo de Firestore. */
  const leerSubcoleccion = async <T,>(patientId: string, sub: string) =>
    (await getDocs(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/${sub}`))).docs.map((d) => ({
      ...(d.data() as T),
      id: d.id,
    }));

  /** Igual, pero sin aceptar la copia del aparato: para lo que reescribe totales a partir de lo leído. */
  const leerSubcoleccionDelServidor = async <T,>(patientId: string, sub: string) =>
    (await getDocsFromServer(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/${sub}`))).docs.map((d) => ({
      ...(d.data() as T),
      id: d.id,
    }));

  /** Quita presupuestos de citas no atendidas y sin pagos de UN paciente, con
   * los mismos resúmenes (totales, pendientes, saldo) que cualquier baja de
   * presupuesto. Todo se re-valida con los datos reales de Firestore. */
  const quitarPresupuestosSinPagarDe = async (
    patientId: string,
    citasPorId: Map<string, CitaMinima>,
    soloIds?: Set<string>
  ): Promise<PresupuestoDeCitaNoAtendida[]> => {
    if (!clinicUid) return [];
    const [presupuestos, pagos, devoluciones] = await Promise.all([
      leerSubcoleccionDelServidor<SavedBudget>(patientId, "presupuestos"),
      leerSubcoleccionDelServidor<Pago>(patientId, "pagos"),
      leerSubcoleccionDelServidor<DevolucionPago>(patientId, "devoluciones"),
    ]);
    const nombre = patients.find((p) => p.id === patientId)?.name ?? "";
    const candidatos = presupuestosDeCitasNoAtendidas({ patientId, patientName: nombre, presupuestos, pagos }, citasPorId).filter(
      (c) => !soloIds || soloIds.has(c.presupuestoId)
    );
    if (candidatos.length === 0) return [];
    const ids = new Set(candidatos.map((c) => c.presupuestoId));
    const next = presupuestos.filter((p) => !ids.has(p.id));
    archivarYEliminar(
      `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/presupuestos`,
      presupuestos.filter((p) => ids.has(p.id)) as unknown as ({ id: string } & Record<string, unknown>)[]
    );
    registrarDeltaPresupuestos(presupuestos, next);
    registrarPresupuestosPendientesDetalle(patientId, presupuestos, next);
    registrarPresupuestosCreadosDetalle(patientId, presupuestos, next);
    registrarSaldoPendiente(patientId, next, pagos, devoluciones);
    return candidatos;
  };

  const revisarFinanzasContraPagos = async (onProgreso?: (hechos: number, total: number) => void) => {
    exigirConexion("revisar el resumen de cobros", enLineaAhora());
    if (!clinicUid) throw new Error("Sin clínica activa.");
    const lista = patients.filter((p) => !p.fusionadoEnId);
    const pagos: Pago[] = [];
    let hechos = 0;
    const concurrencia = 8;
    for (let i = 0; i < lista.length; i += concurrencia) {
      const grupo = lista.slice(i, i + concurrencia);
      const leidos = await Promise.all(grupo.map((p) => leerSubcoleccionDelServidor<Pago>(p.id, "pagos")));
      leidos.forEach((l) => pagos.push(...l));
      hechos += grupo.length;
      onProgreso?.(hechos, lista.length);
    }
    return { ...construirFinanzasDesdePagos(pagos, finanzas), actual: finanzas };
  };

  const aplicarFinanzasRecalculadas = async (nuevo: FinanzasConfig) => {
    exigirConexion("corregir el resumen de cobros", enLineaAhora());
    if (!clinicUid) throw new Error("Sin clínica activa.");
    // Sin merge: reemplaza el documento completo, así también se quitan fechas que sobraban.
    await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/config/finanzas`), nuevo);
    // Reconstruido contra los pagos reales: lo que se hubiera perdido ya está
    // de vuelta, así que el aviso deja de tener de qué avisar.
    setResumenCobrosFallo(false);
  };

  // El resumen de cobros (de donde salen Fondos y el Corte de Caja) a veces se queda corto respecto de los pagos reales:
  // un cobro que no pasó por la suma al registrarse, o días de antes de que existiera el desglose por doctor. Aquí se
  // repara solo, una vez al día como máximo y solo para el administrador, y SIN quitar nada: se leen los pagos reales y
  // únicamente se SUMA lo que le falte al resumen (como incremento, igual que cada pago nuevo). Si en alguna celda el
  // resumen trae más que los pagos, se deja tal cual. Los pagos, recibos y expedientes no se tocan.
  useEffect(() => {
    if (!clinicUid || rol !== "admin" || !finanzasCargadas || patients.length === 0 || completandoResumen.current) return;
    if (!resumenDesalineadoConBitacora(finanzas, pagosRealizados, PAGOS_REALIZADOS_DESDE)) return;
    const llave = `mo:resumen-cobros-completado:${clinicUid}`;
    try {
      if (Date.now() - Number(localStorage.getItem(llave) ?? 0) < 24 * 60 * 60 * 1000) return;
    } catch {
      // Sin almacenamiento local no hay forma de limitar la frecuencia: se intenta solo una vez por sesión.
    }
    // Se espera un momento: justo después de registrar un pago la bitácora ya lo trae y el resumen tarda en recibir su
    // suma, y eso se vería como un descuadre que no lo es. Si algo cambia en ese lapso, el efecto se reinicia.
    const espera = setTimeout(() => {
      try {
        localStorage.setItem(llave, String(Date.now()));
      } catch {
        // ver arriba
      }
      completar();
    }, 20000);
    const completar = () => {
      completandoResumen.current = true;
      (async () => {
        try {
          const reconstruido = await revisarFinanzasContraPagos();
          // La base se vuelve a leer del servidor para no completar sobre una copia vieja.
          const ref = doc(db, `${rutaDatosClinica(clinicUid)}/config/finanzas`);
          const guardado = ((await getDocFromServer(ref)).data() ?? finanzasInicial) as FinanzasConfig;
          const { deltas, faltante } = deltasParaCompletar(guardado, reconstruido.nuevo);
          if (!deltas) return;
          await setDoc(ref, aIncrementos(deltas, increment), { merge: true });
          setResumenCompletado(faltante);
          setResumenCobrosFallo(false);
        } catch (err) {
          console.error("No se pudo completar el resumen de cobros contra los pagos reales", err);
        } finally {
          completandoResumen.current = false;
        }
      })();
    };
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, rol, finanzasCargadas, patients.length, finanzas, pagosRealizados]);

  // Presupuestos ya creados antes de que el detalle supiera si estaban cobrados: se revisan UNA vez contra los pagos reales de
  // sus pacientes (solo los que aparecen en el detalle, no toda la clínica) y se les pone la marca, que de ahí en adelante se
  // mantiene al día con cada pago. Solo escribe la marca; no toca presupuestos ni pagos.
  const marcandoCobrados = useRef(false);
  useEffect(() => {
    if (!clinicUid || rol !== "admin" || marcandoCobrados.current) return;
    const sinMarca = Object.values(presupuestosCreadosDetalle.porPresupuesto).filter((e) => !esServicioRealizado(e.id) && e.cobrado === undefined);
    if (sinMarca.length === 0) return;
    const espera = setTimeout(() => {
      marcandoCobrados.current = true; // un solo intento por sesión: si falla algo se reintenta en la siguiente
      (async () => {
        try {
          const pacientes = [...new Set(sinMarca.map((e) => e.patientId))];
          const cambios: Record<string, boolean> = {};
          const concurrencia = 8;
          for (let i = 0; i < pacientes.length; i += concurrencia) {
            await Promise.all(
              pacientes.slice(i, i + concurrencia).map(async (pid) => {
                const [presupuestos, pagos, devoluciones] = await Promise.all([
                  leerSubcoleccionDelServidor<SavedBudget>(pid, "presupuestos"),
                  leerSubcoleccionDelServidor<Pago>(pid, "pagos"),
                  leerSubcoleccionDelServidor<DevolucionPago>(pid, "devoluciones"),
                ]);
                for (const e of sinMarca.filter((x) => x.patientId === pid)) {
                  const p = presupuestos.find((x) => x.id === e.id);
                  // Un presupuesto que ya no existe no se puede revisar: se deja sin marca.
                  if (p) cambios[e.id] = presupuestoCobrado(p, pagos, devoluciones);
                }
              })
            );
          }
          if (Object.keys(cambios).length > 0) setPresupuestosCreadosDetalle((prev) => conCobradosAplicados(prev, cambios));
        } catch (err) {
          console.error("No se pudo revisar qué presupuestos ya están cobrados", err);
        }
      })();
    }, 15000);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicUid, rol, presupuestosCreadosDetalle]);

  const quitarPresupuestosDeCitasNoAtendidas = async (items: PresupuestoDeCitaNoAtendida[]) => {
    exigirConexion("quitar presupuestos", enLineaAhora());
    const citasPorId = new Map<string, CitaMinima>(citas.map((c) => [c.id, c]));
    const porPaciente = new Map<string, Set<string>>();
    items.forEach((i) => porPaciente.set(i.patientId, (porPaciente.get(i.patientId) ?? new Set()).add(i.presupuestoId)));
    let total = 0;
    for (const [pid, ids] of porPaciente) total += (await quitarPresupuestosSinPagarDe(pid, citasPorId, ids)).length;
    return total;
  };

  const unirPresupuestoDuplicado = async (d: PosibleDuplicado): Promise<{ ok: boolean; mensaje: string }> => {
    if (!enLineaAhora()) return { ok: false, mensaje: mensajeSinConexion("unir presupuestos") };
    if (!clinicUid) return { ok: false, mensaje: "Sin clínica activa." };
    try {
      const [presupuestos, pagos, devoluciones] = await Promise.all([
        leerSubcoleccionDelServidor<SavedBudget>(d.patientId, "presupuestos"),
        leerSubcoleccionDelServidor<Pago>(d.patientId, "pagos"),
        leerSubcoleccionDelServidor<DevolucionPago>(d.patientId, "devoluciones"),
      ]);
      const deCita = presupuestos.find((p) => p.id === d.presupuestoCitaId);
      const deExtra = presupuestos.find((p) => p.id === d.presupuestoPagoId);
      if (!deCita || !deExtra) return { ok: false, mensaje: "Ya cambió: alguno de los dos presupuestos no existe." };
      const plan = planUnion(deCita, deExtra);
      if (!plan) return { ok: false, mensaje: "Los renglones no coinciden uno a uno; revísalo a mano en el expediente." };
      const etiquetas = new Map(deCita.items.map((i) => [i.id, i.note || i.procedure]));
      const pagosNuevos = aplicarUnionAPagos(pagos, plan, etiquetas);
      const base = `${rutaDatosClinica(clinicUid)}/pacientes/${d.patientId}`;
      // 1) los pagos pasan a descontar del presupuesto de la cita (el monto cobrado no cambia).
      await Promise.all(
        pagosNuevos.filter((p, i) => p !== pagos[i]).map((p) => setDoc(doc(db, `${base}/pagos`, p.id), p))
      );
      // 2) se quita el presupuesto duplicado (a la Papelera) con sus resúmenes.
      const next = presupuestos.filter((p) => p.id !== deExtra.id);
      archivarYEliminar(`${base}/presupuestos`, [deExtra] as unknown as ({ id: string } & Record<string, unknown>)[]);
      registrarDeltaPresupuestos(presupuestos, next);
      registrarPresupuestosPendientesDetalle(d.patientId, presupuestos, next);
      registrarPresupuestosCreadosDetalle(d.patientId, presupuestos, next);
      registrarSaldoPendiente(d.patientId, next, pagosNuevos, devoluciones);
      return { ok: true, mensaje: "Unidos: el pago ahora descuenta del presupuesto de la cita." };
    } catch (err) {
      console.error("No se pudo unir el presupuesto duplicado", err);
      return { ok: false, mensaje: "No se pudo unir. Revisa tu conexión e intenta de nuevo." };
    }
  };

  const corregirControlPorError = async (p: PropuestaControl): Promise<{ ok: boolean; mensaje: string }> => {
    if (!enLineaAhora()) return { ok: false, mensaje: mensajeSinConexion("corregir presupuestos") };
    if (!clinicUid) return { ok: false, mensaje: "Sin clínica activa." };
    try {
      const [presupuestos, pagos, devoluciones] = await Promise.all([
        leerSubcoleccionDelServidor<SavedBudget>(p.patientId, "presupuestos"),
        leerSubcoleccionDelServidor<Pago>(p.patientId, "pagos"),
        leerSubcoleccionDelServidor<DevolucionPago>(p.patientId, "devoluciones"),
      ]);
      // Se vuelve a decidir con los datos reales de ahora: si algo cambió
      // desde que se armó la lista, no se aplica lo que ya no corresponde.
      const vigente = controlesPorError({ patientId: p.patientId, patientName: p.patientName, presupuestos, pagos }).find(
        (c) => c.presupuestoId === p.presupuestoId
      );
      if (!vigente) return { ok: false, mensaje: "Ya cambió: este presupuesto ya no aparece como control por error." };
      if (vigente.accion === "revisar") return { ok: false, mensaje: vigente.motivoRevisar ?? "Hay que revisarlo a mano." };
      const base = `${rutaDatosClinica(clinicUid)}/pacientes/${p.patientId}`;
      const pagosNuevos = vigente.accion === "pasar_pagos" ? aplicarMovimientosAPagos(pagos, vigente.movimientos) : pagos;
      // 1) los pagos pasan a descontar del presupuesto principal (el monto cobrado no cambia).
      await Promise.all(pagosNuevos.filter((x, i) => x !== pagos[i]).map((x) => setDoc(doc(db, `${base}/pagos`, x.id), x)));
      // 2) el presupuesto de control se quita a la Papelera, con sus resúmenes.
      const control = presupuestos.find((x) => x.id === p.presupuestoId)!;
      const next = presupuestos.filter((x) => x.id !== p.presupuestoId);
      archivarYEliminar(`${base}/presupuestos`, [control] as unknown as ({ id: string } & Record<string, unknown>)[]);
      registrarDeltaPresupuestos(presupuestos, next);
      registrarPresupuestosPendientesDetalle(p.patientId, presupuestos, next);
      registrarPresupuestosCreadosDetalle(p.patientId, presupuestos, next);
      registrarSaldoPendiente(p.patientId, next, pagosNuevos, devoluciones);
      return {
        ok: true,
        mensaje:
          vigente.accion === "pasar_pagos"
            ? `Listo: los pagos pasaron al presupuesto ${vigente.destinoFolio} y el control se quitó.`
            : "Listo: el control se quitó.",
      };
    } catch (err) {
      console.error("No se pudo corregir el presupuesto de control", err);
      return { ok: false, mensaje: "No se pudo completar. Revisa tu conexión e intenta de nuevo." };
    }
  };

  const registrarDevolucion = async (devolucionId: string, input: DevolucionInput, patientName: string) => {
    if (!clinicUid) throw new Error("Sin clínica activa.");
    // Atómico y garantizado: si esto no lanza, el dinero ya quedó
    // registrado como devuelto — punto final. Nunca se le pide al usuario
    // repetir esta llamada por un fallo posterior de sincronización.
    const { devolucion } = await completarDevolucion(db, clinicUid, devolucionId, input, uid, patientName);
    // El cashback que generó ese pago baja en la misma proporción en que se devolvió.
    const pagoDevuelto = (pagosPorPaciente[input.patientId] ?? []).find((p) => p.id === devolucion.pagoOrigenId);
    if (pagoDevuelto) {
      const ahoraIso = new Date().toISOString();
      setCashbackMovimientos((prevMovs) => revertirCashbackPorDevolucion(prevMovs, pagoDevuelto.id, devolucion.monto, pagoDevuelto.total, ahoraIso));
    }
    let saldoSincronizado = true;
    try {
      // Recompute completo con la devolución ya incluida — devolucionesPorPaciente
      // todavía puede no traerla si el onSnapshot no ha llegado, así que se
      // agrega explícitamente a la lista usada para este cálculo puntual.
      const devolucionesConEsta = [
        ...(devolucionesPorPaciente[input.patientId] ?? []).filter((d) => d.id !== devolucion.id),
        devolucion,
      ];
      registrarSaldoPendiente(
        input.patientId,
        presupuestosPorPaciente[input.patientId] ?? [],
        pagosPorPaciente[input.patientId] ?? [],
        devolucionesConEsta
      );
    } catch (err) {
      console.error("No se pudo sincronizar saldosPendientes tras la devolución", err);
      saldoSincronizado = false;
    }
    return { devolucion, saldoSincronizado };
  };

  const encolarDevolucion = async (devolucionId: string, input: DevolucionInput, patientName: string) => {
    if (!clinicUid) throw new Error("Sin clínica activa.");
    const id = `dev-${devolucionId}`;
    // Doble clic o reintento: si ya está en la cola (o ya se confirmó) no se vuelve a crear.
    if (await obtenerTarea(id)) return;
    const tarea: TareaDevolucion = {
      id,
      tipo: "devolucion",
      clinicUid,
      uid,
      creadoEn: Date.now(),
      estado: "pendiente",
      intentos: 0,
      proximoIntento: 0,
      patientId: input.patientId,
      patientName,
      devolucionId,
      input,
    };
    await agregarTarea(tarea);
  };

  /** Lo de después de que el servidor confirma una devolución que esperó en la cola: devolver el cashback que generó el
   * pago y poner al día el saldo del paciente. Se lee todo del servidor (no de la memoria del dispositivo, que puede no
   * tener cargado a ese paciente). */
  const aplicarEfectosDeDevolucionEnCola = async (t: TareaDevolucion) => {
    const raiz = rutaDatosClinica(clinicUid);
    const base = `${raiz}/pacientes/${t.patientId}`;
    const [pagoSnap, devSnap] = await Promise.all([
      getDoc(doc(db, `${base}/pagos/${t.input.pagoOrigenId}`)),
      getDoc(doc(db, `${base}/devoluciones/${t.devolucionId}`)),
    ]);
    if (pagoSnap.exists() && devSnap.exists()) {
      const pago = { ...(pagoSnap.data() as Pago), id: pagoSnap.id };
      const dev = devSnap.data() as DevolucionPago;
      const movRef = doc(db, `${raiz}/cashbackMovimientos/${idCashbackGenerado(pago.id)}`);
      const movSnap = await getDoc(movRef);
      if (movSnap.exists()) {
        const antes = [{ ...(movSnap.data() as MovimientoCashback), id: movSnap.id }];
        const despues = revertirCashbackPorDevolucion(antes, pago.id, dev.monto, pago.total, new Date().toISOString());
        const nuevo = despues.find((m) => m.id === movSnap.id);
        if (!nuevo) await deleteDoc(movRef);
        else if (nuevo !== antes[0]) await setDoc(movRef, nuevo);
      }
    }
    const [presupuestos, pagos, devoluciones] = await Promise.all([
      leerSubcoleccion<SavedBudget>(t.patientId, "presupuestos"),
      leerSubcoleccion<Pago>(t.patientId, "pagos"),
      leerSubcoleccion<DevolucionPago>(t.patientId, "devoluciones"),
    ]);
    registrarSaldoPendiente(t.patientId, presupuestos, pagos, devoluciones);
  };

  /** Cola de pendientes de este dispositivo (devoluciones sin conexión, fotos por subir): se procesa sola cuando hay
   * conexión y se reintenta cada pocos segundos mientras quede algo (ver `procesadorCola.ts`). Si dos pestañas de la
   * misma cuenta están abiertas, solo una procesa a la vez. */
  const { tareas: tareasDeCola } = useColaDeEstaCuenta(clinicUid, uid);
  const enLineaParaCola = useEnLinea();
  const procesarColaRef = useRef<() => Promise<void>>(async () => undefined);
  procesarColaRef.current = async () => {
    if (!clinicUid) return;
    const deps: DependenciasProcesador = {
      ahora: () => Date.now(),
      confirmarDevolucion: async (t) => {
        const { idempotente } = await completarDevolucion(db, clinicUid, t.devolucionId, t.input, t.uid, t.patientName);
        return { idempotente };
      },
      aplicarEfectosDevolucion: aplicarEfectosDeDevolucionEnCola,
      subirFoto: async (t: TareaFoto) => {
        const url = await subirArchivoDeFoto(t.registro.path, t.blob);
        await agregarFotoAlExpediente(db, clinicUid, t.patientId, t.campo, { ...t.registro, url });
      },
      guardar: (id, cambios) => actualizarTarea(id, cambios),
      obtener: (id) => obtenerTarea(id),
      quitar: (id) => quitarTarea(id),
    };
    await conCandadoDeCola(async () => {
      await procesarCola(leerCola(), clinicUid, uid, deps);
    });
  };
  const hayPendientesEnCola = tareasDeCola.some((t) => t.estado === "pendiente");
  useEffect(() => {
    if (!clinicUid || !enLineaParaCola || !hayPendientesEnCola) return;
    void procesarColaRef.current();
    const t = setInterval(() => void procesarColaRef.current(), 8_000);
    return () => clearInterval(t);
  }, [clinicUid, enLineaParaCola, hayPendientesEnCola, tareasDeCola.length]);

  const cancelarDevolucion = async (patientId: string, devolucionId: string) => {
    if (!clinicUid) return;
    await cancelarDevolucionBorrador(db, clinicUid, patientId, devolucionId, uid);
    await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/devolucionesLog/${devolucionId}-cancelada`), {
      id: `${devolucionId}-cancelada`,
      tipo: "devolucion_cancelada",
      patientId,
      patientName: patients.find((p) => p.id === patientId)?.name ?? "",
      devolucionId,
      pagoOrigenId: "",
      uid,
      creadoEn: new Date().toISOString(),
    } satisfies EventoDevolucionLog);
  };

  const corregirDevolucion = async (
    patientId: string,
    devolucionId: string,
    correccion: { motivo: string; montoRegresado?: number }
  ) => {
    if (!clinicUid) return;
    await registrarCorreccionDevolucion(db, clinicUid, patientId, devolucionId, correccion, uid);
    await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/devolucionesLog/${devolucionId}-correccion`), {
      id: `${devolucionId}-correccion`,
      tipo: "devolucion_corregida",
      patientId,
      patientName: patients.find((p) => p.id === patientId)?.name ?? "",
      devolucionId,
      pagoOrigenId: "",
      motivo: correccion.motivo,
      uid,
      creadoEn: new Date().toISOString(),
    } satisfies EventoDevolucionLog);
  };

  /** Adjunta la firma de recepción ya subida a Storage a una devolución YA
   * completada — nunca transaccional, un fallo aquí no debe sugerir que la
   * devolución falló (ver ronda 2 punto 9 del plan). */
  const agregarFirmaRecepcionDevolucion = async (
    patientId: string,
    devolucionId: string,
    pagoOrigenId: string,
    path: string,
    url: string
  ) => {
    if (!clinicUid) return;
    const ref = doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/devoluciones/${devolucionId}`);
    await updateDoc(ref, { firmaRecepcionStoragePath: path, firmaRecepcionUrl: url });
    await setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/devolucionesLog/${devolucionId}-firma`), {
      id: `${devolucionId}-firma`,
      tipo: "firma_recepcion_agregada",
      patientId,
      patientName: patients.find((p) => p.id === patientId)?.name ?? "",
      devolucionId,
      pagoOrigenId,
      uid,
      creadoEn: new Date().toISOString(),
    } satisfies EventoDevolucionLog);
  };

  const setComparativasPaciente = (patientId: string, updater: Updater<ComparativaRehabilitacion[]>) => {
    if (!clinicUid) return;
    const prevArr = comparativasPorPaciente[patientId] ?? [];
    const next = resolveUpdater(updater, prevArr);
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/comparativas`, prevArr, next);
    setComparativasPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  /** Agrega a `otsLog` (Reportes → OTs) cada solicitud de laboratorio nueva
   * — bitácora de creación, mismo patrón que `presupuestosLog`. */
  const registrarLogOts = (patientId: string, prevArr: SolicitudLaboratorio[], next: SolicitudLaboratorio[]) => {
    const prevIds = new Set(prevArr.map((s) => s.id));
    const nuevas = next.filter((s) => !prevIds.has(s.id));
    if (nuevas.length === 0) return;
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const entradas: OtLogEntry[] = nuevas.map((s) => ({
      id: s.id,
      patientId,
      patientName,
      tipo: s.tipo,
      laboratorio: s.laboratorio,
      trabajo: s.trabajo,
      medico: s.medico,
      fechaEnvio: s.fechaEnvio,
      costo: s.costo,
      creadoEn: new Date().toISOString(),
      dientes: s.dientes.length > 0 ? s.dientes : undefined,
    }));
    setOtsLog((prev) => [...entradas, ...prev]);
  };

  /** Refleja en `otsLog` los campos visibles en Proveedores → Laboratorio
   * Dental → "Órdenes enviadas" cuando una solicitud existente cambia (no
   * cuando se crea — eso ya lo cubre registrarLogOts) — para que editar
   * desde cualquiera de los dos paneles se vea igual en el otro. Si la
   * solicitud no tiene entrada en otsLog (legado, de antes de que
   * existiera esta bitácora), no hay nada que reflejar — no es un error. */
  const reflejarEnOtsLog = async (id: string, siguiente: SolicitudLaboratorio) => {
    if (!clinicUid || !otsLog.some((o) => o.id === id)) return;
    await updateDoc(doc(db, `${rutaDatosClinica(clinicUid)}/otsLog/${id}`), {
      laboratorio: siguiente.laboratorio,
      trabajo: siguiente.trabajo,
      medico: siguiente.medico,
      costo: siguiente.costo,
      dientes: siguiente.dientes.length > 0 ? siguiente.dientes : deleteField(),
    }).catch((err) => console.error(`No se pudo reflejar en otsLog/${id}`, err));
  };

  const eliminarDeOtsLog = async (id: string) => {
    if (!clinicUid || !otsLog.some((o) => o.id === id)) return;
    await deleteDoc(doc(db, `${rutaDatosClinica(clinicUid)}/otsLog/${id}`)).catch((err) =>
      console.error(`No se pudo eliminar otsLog/${id}`, err)
    );
  };

  /** Refleja en `config/laboratoriosPendientes` el detalle (no solo el
   * conteo) de cada solicitud sin recibir, para poder listarlas agrupadas
   * por fecha de entrega en el Dashboard sin cargar cada expediente — mismo
   * patrón incremental que `registrarSaldoPendiente`. Se quita del mapa la
   * orden que se marca "Recibido" o que se elimina. */
  const registrarLaboratoriosPendientes = (
    patientId: string,
    prevArr: SolicitudLaboratorio[],
    next: SolicitudLaboratorio[]
  ) => {
    const patientName = patients.find((p) => p.id === patientId)?.name ?? "";
    const prevIds = new Set(prevArr.map((s) => s.id));
    const nextIds = new Set(next.map((s) => s.id));
    const cambiaron = next.filter((s) => {
      const antes = prevArr.find((p) => p.id === s.id);
      return !antes || JSON.stringify(antes) !== JSON.stringify(s);
    });
    const eliminadas = [...prevIds].filter((id) => !nextIds.has(id));
    if (cambiaron.length === 0 && eliminadas.length === 0) return;
    setLaboratoriosPendientes((prev) => {
      const porOrden = { ...prev.porOrden };
      cambiaron.forEach((s) => {
        if (s.estatus === "Recibido") {
          delete porOrden[s.id];
        } else {
          porOrden[s.id] = {
            id: s.id,
            patientId,
            patientName,
            tipo: s.tipo,
            laboratorio: s.laboratorio,
            trabajo: s.trabajo,
            fechaEntrega: s.fechaEntrega,
            estatus: s.estatus,
            actualizadoEn: new Date().toISOString(),
          };
        }
      });
      eliminadas.forEach((id) => delete porOrden[id]);
      return { porOrden };
    });
  };

  /** Núcleo compartido: persiste el arreglo completo de un paciente y
   * dispara todos los efectos derivados (estadísticas pendientes, panel
   * del Dashboard, otsLog) a partir de prevArr/next explícitos — nunca lee
   * el estado local directamente, así que sirve tanto para el caso normal
   * (setLaboratoriosPaciente, partiendo de laboratoriosPorPaciente ya
   * cargado) como para el caso donde el paciente no tiene su Expediente
   * abierto en esta sesión (ver *Directa más abajo, que primero leen el
   * arreglo real de Firestore). */
  const aplicarCambiosLaboratorios = (
    patientId: string,
    prevArr: SolicitudLaboratorio[],
    next: SolicitudLaboratorio[]
  ) => {
    if (!clinicUid) return;
    syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/laboratorios`, prevArr, next);
    const contarPendientes = (arr: SolicitudLaboratorio[]) =>
      arr.filter((s) => s.estatus !== "Recibido").length;
    const deltaPendientes = contarPendientes(next) - contarPendientes(prevArr);
    sumarAEstadisticas(deltaLaboratoriosPendientes(deltaPendientes));
    registrarLaboratoriosPendientes(patientId, prevArr, next);
    registrarLogOts(patientId, prevArr, next);

    // registrarLogOts de arriba solo cubre altas nuevas — aquí se reflejan
    // en otsLog las solicitudes que ya existían y cambiaron, y se quitan
    // las que se eliminaron, para que "Órdenes enviadas" en Proveedores
    // nunca se desactualice sin importar desde dónde se edite/elimine.
    const prevById = new Map(prevArr.map((s) => [s.id, s]));
    const nextIds = new Set(next.map((s) => s.id));
    next.forEach((s) => {
      const antes = prevById.get(s.id);
      if (antes && JSON.stringify(antes) !== JSON.stringify(s)) void reflejarEnOtsLog(s.id, s);
    });
    prevArr.forEach((s) => {
      if (!nextIds.has(s.id)) void eliminarDeOtsLog(s.id);
    });

    setLaboratoriosPorPacienteState((prev) => ({ ...prev, [patientId]: next }));
  };

  const setLaboratoriosPaciente = (patientId: string, updater: Updater<SolicitudLaboratorio[]>) => {
    if (!clinicUid) return;
    const prevArr = laboratoriosPorPaciente[patientId] ?? [];
    const next = resolveUpdater(updater, prevArr);
    aplicarCambiosLaboratorios(patientId, prevArr, next);
  };

  /** Lee una sola solicitud directo de Firestore, sin suscribirse — para
   * precargar el formulario de edición desde Proveedores → Laboratorio
   * Dental → "Órdenes enviadas", donde el paciente puede no tener su
   * Expediente abierto en esta sesión (y por lo tanto `laboratoriosPorPaciente`
   * no tiene su arreglo todavía). */
  const obtenerSolicitudLaboratorio = async (
    patientId: string,
    id: string
  ): Promise<SolicitudLaboratorio | null> => {
    if (!clinicUid) return null;
    const snap = await getDoc(doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/laboratorios/${id}`));
    if (!snap.exists()) return null;
    return { ...(snap.data() as SolicitudLaboratorio), id: snap.id };
  };

  /** Variantes de setLaboratoriosPaciente para cuando no se puede partir
   * del estado local ya cargado (mismo caso que obtenerSolicitudLaboratorio
   * arriba) — leen el arreglo real de Firestore primero, para que
   * aplicarCambiosLaboratorios calcule los deltas de pendientes/otsLog
   * contra el estado real y no contra un arreglo vacío. */
  const actualizarSolicitudLaboratorioDirecta = async (
    patientId: string,
    id: string,
    cambios: Partial<Omit<SolicitudLaboratorio, "id">>
  ) => {
    if (!clinicUid) return;
    const snap = await getDocs(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/laboratorios`));
    const prevArr = snap.docs.map((d) => ({ ...(d.data() as SolicitudLaboratorio), id: d.id }));
    const next = prevArr.map((s) => (s.id === id ? { ...s, ...cambios } : s));
    aplicarCambiosLaboratorios(patientId, prevArr, next);
  };

  const eliminarSolicitudLaboratorioDirecta = async (patientId: string, id: string) => {
    if (!clinicUid) return;
    const snap = await getDocs(collection(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/laboratorios`));
    const prevArr = snap.docs.map((d) => ({ ...(d.data() as SolicitudLaboratorio), id: d.id }));
    const next = prevArr.filter((s) => s.id !== id);
    aplicarCambiosLaboratorios(patientId, prevArr, next);
  };

  // Solo escribe notas v1 (PSOAP legado) — nunca debe tocar documentos v2
  // ("Registrar atención de hoy"), que viven en la misma subcolección. Por
  // eso el diff de syncFirestoreList se corre SOLO contra el subconjunto v1
  // de prev/next: si se le pasara el arreglo completo (v1+v2) filtrado a v1
  // antes de compararlo, cualquier nota v2 quedaría "faltante" del lado
  // `next` y syncFirestoreList la borraría de Firestore por diff. Filtrando
  // igual en ambos lados (prev Y next) antes de diffar, los documentos v2
  // nunca entran a la comparación — ni se escriben ni se borran.
  const setNotasEvolucionPaciente = (patientId: string, updater: Updater<NotaEvolucion[]>) => {
    if (!clinicUid) return;
    setNotasEvolucionPorPacienteState((prev) => {
      const prevAll = prev[patientId] ?? [];
      const prevV1 = prevAll.filter((n): n is NotaEvolucion => !esNotaV2(n) && !esNotaAdministrativa(n));
      // v2 y administrativas conviven en el mismo arreglo pero nunca pasan
      // por este diff (mismo motivo documentado arriba para v2) — ambas se
      // preservan tal cual.
      const otrasExistentes = prevAll.filter((n) => esNotaV2(n) || esNotaAdministrativa(n));
      const nextV1 = resolveUpdater(updater, prevV1);
      syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/notasEvolucion`, prevV1, nextV1);
      return { ...prev, [patientId]: [...nextV1, ...otrasExistentes] };
    });
  };

  // ---- Escrituras dedicadas de notas v2 — cada una es un setDoc/updateDoc
  // puntual por id, nunca el diff de array completo de arriba (ver §2/§1.6
  // del plan de rediseño: el riesgo de borrar por diff y la incompatibilidad
  // con serverTimestamp()). El listener ya activo sobre notasEvolucion (ver
  // cargarDatosPaciente) refleja el resultado en notasEvolucionPorPaciente
  // automáticamente — no hace falta actualizar el estado local aquí. ----

  function notaEvolucionDocRef(patientId: string, notaId: string) {
    return doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/notasEvolucion`, notaId);
  }

  // Las escrituras de notas no esperan al servidor sin conexión (ver escrituraSinEsperar.ts).
  const guardarBorradorNota = async (patientId: string, nota: NotaEvolucionV2): Promise<Escritura> => {
    if (!clinicUid) return escrituraYaConfirmada();
    return escribirSinColgarse(setDoc(notaEvolucionDocRef(patientId, nota.id), nota), enLineaAhora());
  };

  // Crear y guardar son, a nivel de Firestore, la misma operación (setDoc
  // del documento completo) — se distinguen por nombre para que quien llama
  // exprese la intención (primer guardado vs. autoguardado subsecuente).
  const crearBorradorNota = async (patientId: string, nota: NotaEvolucionV2) => {
    const escritura = await guardarBorradorNota(patientId, nota);
    // Abrir la nota de una atención la acredita: su cita pasa sola a "Atendida". Solo al crearla (los autoguardados y la
    // fusión de expedientes no pasan por aquí).
    acreditarAtencionEnCita(patientId, { citaId: nota.encabezado.citaId });
    return escritura;
  };

  /** Nota administrativa (cita Cancelada/Reagendada/No Asistió) — mismo
   * documento hermano de siempre en `notasEvolucion`, sin ciclo de
   * borrador/firma: se guarda completa de una sola vez. */
  const crearNotaAdministrativa = async (patientId: string, nota: NotaEvolucionAdministrativa) => {
    if (!clinicUid) return;
    await escribirSinColgarse(setDoc(notaEvolucionDocRef(patientId, nota.id), nota), enLineaAhora());
  };

  const confirmarHorario = () => {
    setHorario((prev) => confirmarHorarioPuro(prev, uid, new Date().toISOString()));
  };

  const marcarListaParaRevision = async (patientId: string, notaId: string) => {
    if (!clinicUid) return;
    await escribirSinColgarse(
      updateDoc(notaEvolucionDocRef(patientId, notaId), {
        estado: "lista_revision",
        listaParaRevisionEn: new Date().toISOString(),
        actualizadoEn: new Date().toISOString(),
      }),
      enLineaAhora()
    );
  };

  const firmarNota = async (patientId: string, nota: NotaEvolucionV2) => {
    if (!clinicUid) throw new Error("Sin clínica activa.");
    const validacion = validarNotaParaFirmar(nota);
    if (!validacion.valido) {
      throw new Error(validacion.errores[0] ?? "Faltan datos para poder firmar esta nota.");
    }
    const notaFirmada: NotaEvolucionV2 = {
      ...nota,
      estado: "firmada",
      firmadoPorUid: uid,
      // NOM-004: la nota lleva nombre y cédula de quien la elabora, congelados el día que se firma.
      firmante: firmanteParaGuardar(nota.encabezado.medico, identidadDoctorDe(nota.encabezado.medico, recursos)),
      firmadoEn: serverTimestamp(),
      actualizadoEn: new Date().toISOString(),
    };
    return escribirSinColgarse(setDoc(notaEvolucionDocRef(patientId, nota.id), notaFirmada), enLineaAhora());
  };

  const agregarAclaracionNota = async (
    patientId: string,
    notaId: string,
    aclaracion: { motivo: string; contenido: string }
  ) => {
    if (!clinicUid) return;
    const actual = (notasEvolucionPorPaciente[patientId] ?? []).find((n) => n.id === notaId);
    const aclaracionesPrevias = actual && esNotaV2(actual) ? actual.aclaraciones : [];
    const nueva: AclaracionNota = {
      id: `acl${Date.now()}${Math.random().toString(36).slice(2, 8)}`,
      motivo: aclaracion.motivo,
      contenido: aclaracion.contenido,
      autorUid: uid,
      autorNombre: userEmail,
      fecha: new Date().toISOString(),
    };
    await escribirSinColgarse(
      updateDoc(notaEvolucionDocRef(patientId, notaId), {
        aclaraciones: [...aclaracionesPrevias, nueva],
        estado: "con_aclaracion",
        actualizadoEn: new Date().toISOString(),
      }),
      enLineaAhora()
    );
  };

  const setRespuestasHistoriaClinica = (
    patientId: string,
    updater: Updater<RespuestasHistoriaClinica>
  ) => {
    if (!clinicUid) {
      avisarSinClinica();
      return;
    }
    // `prev` puede venir de `respuestasVacias` si la suscripción de este
    // paciente todavía no había resuelto cuando se llama esto (ej. el
    // doctor entró a Historia Clínica y guardó antes de que llegara la
    // primera respuesta real de Firestore) — un `setDoc` normal (sin
    // merge) en ese caso REEMPLAZA TODO el documento y borra cualquier
    // respuesta previa que no estuviera en `prev`. `merge: true` evita
    // esto: solo escribe las claves presentes en `next`, preserva el resto.
    const prev = historiaClinicaPorPaciente[patientId] ?? respuestasVacias;
    const next = resolveUpdater(updater, prev);
    setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/historiaClinica`, "respuestas"), next, {
      merge: true,
    }).catch((err) =>
      avisarFalloGuardado(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/historiaClinica/respuestas`, err)
    );
    setHistoriaClinicaPorPacienteState((p) => ({ ...p, [patientId]: next }));
  };

  const setFotosPaciente = (patientId: string, updater: Updater<FotosPaciente>) => {
    if (!clinicUid) {
      avisarSinClinica();
      return;
    }
    // Mismo riesgo que setRespuestasHistoriaClinica (ver su comentario) —
    // merge: true evita reemplazar todo el documento si `prev` viene de
    // fotosVacias por una suscripción aún no resuelta.
    const prev = fotosPorPaciente[patientId] ?? fotosVacias;
    const next = resolveUpdater(updater, prev);
    setDoc(doc(db, `${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/fotos`, "datos"), next, { merge: true }).catch((err) =>
      avisarFalloGuardado(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/fotos/datos`, err)
    );
    setFotosPorPacienteState((p) => ({ ...p, [patientId]: next }));
  };

  const setMembresiasPaciente = (patientId: string, updater: Updater<PatientMembership[]>) => {
    if (!clinicUid) return;
    setMembresiasPorPacienteState((prev) => {
      const prevArr = prev[patientId] ?? [];
      const next = resolveUpdater(updater, prevArr);
      syncFirestoreList(`${rutaDatosClinica(clinicUid)}/pacientes/${patientId}/membresias`, prevArr, next);
      return { ...prev, [patientId]: next };
    });
  };

  /** Crea la membresía del paciente y, en el mismo movimiento, el pago que la
   * respalda (reutilizando setPagosPaciente, que ya alimenta config/finanzas
   * para que Corte Diario/Semanal/Mensual y Metas queden correctos). */
  const crearMembresiaConPago = (
    patientId: string,
    plan: MembershipPlan,
    fechaInicioISO: string,
    datosPago: { medico: string; formaPago: string; facturar: boolean }
  ) => {
    const pagoId = `${Date.now()}`;
    const fechaDisplay = new Date(`${fechaInicioISO}T00:00:00`).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const pagoMembresia: Pago = {
      id: pagoId,
      fecha: fechaDisplay,
      medico: datosPago.medico,
      formaPago: datosPago.formaPago,
      lineas: [
        {
          id: `${pagoId}-membresia`,
          tratamientoId: null,
          folio: null,
          label: `Membresía: ${plan.nombre}`,
          monto: plan.precio,
        },
      ],
      total: plan.precio,
      facturar: datosPago.facturar,
      firma: null,
    };
    setPagosPaciente(patientId, (prev) => [pagoMembresia, ...prev]);
    // Igual que un pago normal (Pagos.tsx): entra a la bitácora de pagos para que salga en Reportes → Pagos,
    // en el corte de caja y, si está marcado «Activo para facturar», en Facturación → Por facturar.
    setPagosRealizados((prev) => [
      {
        id: pagoId,
        patientId,
        patientName: patients.find((p) => p.id === patientId)?.name ?? "",
        pago: pagoMembresia,
        registradoEn: new Date().toISOString(),
        registradoPor: userEmail,
      },
      ...prev,
    ]);

    const nuevaMembresia: PatientMembership = {
      id: `mem${Date.now()}`,
      planId: plan.id,
      planNombre: plan.nombre,
      precio: plan.precio,
      fechaInicio: fechaInicioISO,
      fechaFin: calcularFechaFin(fechaInicioISO, plan.duracionTipo, plan.duracionDiasPersonalizada),
      estatus: "activa",
      beneficios: plan.beneficios,
      usos: {},
      pagoId,
    };
    setMembresiasPaciente(patientId, (prev) => [nuevaMembresia, ...prev]);
  };

  const activarMembresia = (
    patientId: string,
    plan: MembershipPlan,
    datosPago: { medico: string; formaPago: string; facturar: boolean }
  ) => {
    const hoyISO = toISODate(new Date());
    crearMembresiaConPago(patientId, plan, hoyISO, datosPago);
  };

  const renovarMembresia = (
    patientId: string,
    membresiaAnterior: PatientMembership,
    datosPago: { medico: string; formaPago: string; facturar: boolean }
  ) => {
    const hoyISO = toISODate(new Date());
    const diaSiguienteAlVencimiento = (() => {
      const d = new Date(`${membresiaAnterior.fechaFin}T00:00:00`);
      d.setDate(d.getDate() + 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    })();
    const fechaInicio = diaSiguienteAlVencimiento > hoyISO ? diaSiguienteAlVencimiento : hoyISO;
    const planActual = membershipPlanes.find((p) => p.id === membresiaAnterior.planId);
    const plan: MembershipPlan = planActual ?? {
      id: membresiaAnterior.planId,
      nombre: membresiaAnterior.planNombre,
      precio: membresiaAnterior.precio,
      duracionTipo: "anual",
      renovacionAutomatica: false,
      beneficios: membresiaAnterior.beneficios,
      exclusiones: "",
    };
    crearMembresiaConPago(patientId, plan, fechaInicio, datosPago);
  };

  const usarBeneficio = (
    patientId: string,
    membresiaId: string,
    beneficioId: string,
    profesional: string
  ) => {
    const uso: UsoBeneficio = { fecha: toISODate(new Date()), profesional };
    setMembresiasPaciente(patientId, (prev) =>
      prev.map((m) =>
        m.id === membresiaId
          ? { ...m, usos: { ...m.usos, [beneficioId]: [...(m.usos[beneficioId] ?? []), uso] } }
          : m
      )
    );
  };

  const cancelarMembresia = (patientId: string, membresiaId: string) => {
    setMembresiasPaciente(patientId, (prev) =>
      prev.map((m) => (m.id === membresiaId ? { ...m, estatus: "cancelada" } : m))
    );
  };

  /** Fusiona dos expedientes duplicados — ver "Fusionar Expedientes" en
   * Pacientes y src/lib/fusionExpedientes.ts para la lógica de resolución
   * de conflictos (ya resuelta por quien llama, esta función solo aplica
   * los resultados). Reutiliza los setters existentes de cada colección en
   * vez de escribir a Firestore directo — así cada colección conserva
   * exactamente su propio comportamiento (ej. las notas v2 se guardan con
   * su escritura puntual por id, no con el diff de arreglo de las v1).
   * Nunca limpia ni borra los datos del perdedor — solo los copia hacia el
   * sobreviviente y marca al perdedor como fusionado, para poder recuperar
   * todo si algo saliera mal a medio proceso. */
  const fusionarPacientes = ({
    sobrevivienteId,
    perdedorId,
    camposPacienteResueltos,
    historiaClinicaResuelta,
    fotosResueltas,
  }: {
    sobrevivienteId: string;
    perdedorId: string;
    camposPacienteResueltos: Partial<Patient>;
    historiaClinicaResuelta: RespuestasHistoriaClinica;
    fotosResueltas: FotosPaciente;
  }) => {
    setPresupuestosPaciente(sobrevivienteId, (prev) => [...prev, ...(presupuestosPorPaciente[perdedorId] ?? [])]);
    setPagosPaciente(sobrevivienteId, (prev) => [...prev, ...(pagosPorPaciente[perdedorId] ?? [])], { sinCashback: true });
    setCashbackMovimientos((prev) =>
      prev.map((m) => ({
        ...m,
        patientId: m.patientId === perdedorId ? sobrevivienteId : m.patientId,
        patientName: m.patientId === perdedorId ? (patients.find((p) => p.id === sobrevivienteId)?.name ?? m.patientName) : m.patientName,
        ...(m.destinoId === perdedorId ? { destinoId: sobrevivienteId } : {}),
      }))
    );
    setRecetasPaciente(sobrevivienteId, (prev) => [...prev, ...(recetasPorPaciente[perdedorId] ?? [])]);
    setLaboratoriosPaciente(sobrevivienteId, (prev) => [...prev, ...(laboratoriosPorPaciente[perdedorId] ?? [])]);
    setDiagnosticosPaciente(sobrevivienteId, (prev) => [...prev, ...(diagnosticosPorPaciente[perdedorId] ?? [])]);
    setPlanTratamientoPaciente(sobrevivienteId, (prev) => [...prev, ...(planTratamientoPorPaciente[perdedorId] ?? [])]);
    setMembresiasPaciente(sobrevivienteId, (prev) => [...prev, ...(membresiasPorPaciente[perdedorId] ?? [])]);

    // Notas de evolución: v1, v2 y administrativas conviven en el mismo
    // arreglo pero se escriben distinto — v1 vía el diff de
    // setNotasEvolucionPaciente, v2 y administrativas con su escritura
    // puntual por id (guardarBorradorNota/crearNotaAdministrativa), igual
    // que en cualquier otro guardado normal de esos tipos.
    const notasPerdedor = notasEvolucionPorPaciente[perdedorId] ?? [];
    const notasV1Perdedor = notasPerdedor.filter((n): n is NotaEvolucion => !esNotaV2(n) && !esNotaAdministrativa(n));
    const notasV2Perdedor = notasPerdedor.filter(esNotaV2);
    const notasAdminPerdedor = notasPerdedor.filter(esNotaAdministrativa);
    setNotasEvolucionPaciente(sobrevivienteId, (prev) => [...prev, ...notasV1Perdedor]);
    notasV2Perdedor.forEach((nota) => void guardarBorradorNota(sobrevivienteId, nota));
    notasAdminPerdedor.forEach((nota) => void crearNotaAdministrativa(sobrevivienteId, nota));

    setRespuestasHistoriaClinica(sobrevivienteId, historiaClinicaResuelta);
    setFotosPaciente(sobrevivienteId, fotosResueltas);

    setCitas((prev) => prev.map((c) => (c.patientId === perdedorId ? { ...c, patientId: sobrevivienteId } : c)));
    setPagosEliminados((prev) => prev.map((p) => (p.patientId === perdedorId ? { ...p, patientId: sobrevivienteId } : p)));
    setPagosRealizados((prev) => prev.map((p) => (p.patientId === perdedorId ? { ...p, patientId: sobrevivienteId } : p)));
    setDomiciliaciones((prev) =>
      prev.map((d) => (d.patientId === perdedorId ? { ...d, patientId: sobrevivienteId } : d))
    );
    setEncuestas((prev) => prev.map((e) => (e.patientId === perdedorId ? { ...e, patientId: sobrevivienteId } : e)));

    setPatients((prev) =>
      prev.map((p) => {
        if (p.id === sobrevivienteId) return { ...p, ...camposPacienteResueltos };
        if (p.id === perdedorId) {
          return { ...p, fusionadoEnId: sobrevivienteId, fusionadoEn: new Date().toISOString() };
        }
        return p;
      })
    );
  };

  const marcarAsistencia = (
    personalId: string,
    fecha: string,
    campo: "entrada" | "salida",
    hora: string | null
  ) => {
    const id = `${personalId}_${fecha}`;
    setRegistrosAsistencia((prev) => {
      const existe = prev.find((r) => r.id === id);
      if (existe) return prev.map((r) => (r.id === id ? { ...r, [campo]: hora } : r));
      return [
        ...prev,
        {
          id,
          personalId,
          fecha,
          entrada: campo === "entrada" ? hora : null,
          salida: campo === "salida" ? hora : null,
        },
      ];
    });
  };

  const marcarLlegadaCita = (citaId: string, hora: string | null) => {
    setCitas((prev) => prev.map((c) => (c.id === citaId ? { ...c, horaLlegada: hora } : c)));
  };

  const marcarEstatusCita = (
    citaId: string,
    estatus: CitaEstatus,
    motivo?: MotivoNoAsistencia,
    opciones?: OpcionesEstatusCita
  ) => {
    setCitas((prev) => prev.map((c) => (c.id === citaId ? aplicarEstatusConMotivo(c, estatus, motivo, opciones) : c)));
    // Cambiar el estatus de una cita (cancelar, reagendar, inasistencia, atendida) NO toca tratamientos, cargos ni
    // pagos: la agenda no tiene efectos económicos. Un cargo por cancelación, si se quiere, es una acción explícita.
  };

  /** Agrega al lote un registro de la bitácora de accesos (quién, qué, a quién y cuándo — la hora la pone el
   * servidor). Va en el MISMO lote que el cambio, así nunca hay un cambio de acceso sin su constancia. */
  const anotarAcceso = (
    lote: WriteBatch,
    datos: Omit<RegistroBitacoraAcceso, "id" | "en" | "clinicId" | "actorUid" | "actorCorreo">
  ) => {
    if (!clinicUid) return;
    lote.set(doc(collection(db, "clinicAccessLog")), {
      ...construirRegistroAcceso({ clinicId: clinicUid, actorUid: uid, actorCorreo: userEmail, ...datos }),
      en: serverTimestamp(),
    });
  };

  const invitarColaborador = async (data: {
    nombre: string;
    correo: string;
    whatsapp: string;
    rol: RolClinica;
  }) => {
    exigirConexion("invitar a tu equipo", enLineaAhora());
    if (!clinicUid) return;
    const correo = data.correo.trim().toLowerCase();
    // Con correo: id determinístico clinicId_correo — lo que la sesión que
    // se registra con ese correo puede "reclamar" sola (ver reglas de
    // Firestore / existsClaimableInvite). Sin correo (solo WhatsApp) no hay
    // forma de detectar esa sesión automáticamente, así que se usa un id
    // aparte; agregar el correo después (actualizarCorreoInvitacion) migra
    // la invitación al id correcto para que sí se pueda reclamar.
    const inviteId = correo ? `${clinicUid}_${correo}` : `${clinicUid}_pendiente_${Date.now()}`;
    const lote = writeBatch(db);
    lote.set(doc(db, "clinicInvites", inviteId), {
      clinicId: clinicUid,
      nombreClinica: clinicInfo?.nombre || "",
      email: correo,
      nombre: data.nombre.trim(),
      whatsapp: data.whatsapp.trim(),
      role: data.rol,
      status: "pending",
    } satisfies ClinicInvite);
    anotarAcceso(lote, { accion: "invito", objetivoNombre: data.nombre.trim(), objetivoCorreo: correo, rolNuevo: data.rol });
    await lote.commit();
  };

  const eliminarInvitacion = async (inviteId: string) => {
    await deleteDoc(doc(db, "clinicInvites", inviteId));
  };

  const actualizarWhatsappInvitacion = async (inviteId: string, whatsapp: string) => {
    const invite = invitacionesPendientes.find((i) => i.id === inviteId);
    if (!invite) return;
    await setDoc(doc(db, "clinicInvites", inviteId), { ...invite, whatsapp }, { merge: true });
  };

  /** Completa el correo de una invitación que se creó solo con WhatsApp. Como
   * el id del documento debe ser clinicId_correo para que esa persona pueda
   * reclamarla sola al iniciar sesión, esto migra el documento (crea uno
   * nuevo con el id correcto y borra el viejo) en vez de solo actualizar el
   * campo — de lo contrario el correo quedaría guardado pero la invitación
   * seguiría sin poder detectarse automáticamente. */
  const actualizarCorreoInvitacion = async (inviteId: string, correo: string) => {
    const invite = invitacionesPendientes.find((i) => i.id === inviteId);
    if (!invite || !clinicUid) return;
    const correoLimpio = correo.trim().toLowerCase();
    if (!correoLimpio || correoLimpio === invite.email) return;
    const nuevoId = `${clinicUid}_${correoLimpio}`;
    const { id: _id, ...datos } = invite;
    await setDoc(doc(db, "clinicInvites", nuevoId), { ...datos, email: correoLimpio });
    if (nuevoId !== inviteId) await deleteDoc(doc(db, "clinicInvites", inviteId));
  };

  const miembroPorId = (memberId: string) => miembrosDeLaClinica.find((c) => `${c.clinicId}_${c.uid}` === memberId);

  /** Borra por completo el registro del integrante (solo para quitar solicitudes o registros ya inactivos que no
   * hacen falta). Para dejar de dar acceso a alguien sin perder su historial, usa `desactivarColaborador`. */
  const eliminarColaborador = async (memberId: string) => {
    const miembro = miembroPorId(memberId);
    const lote = writeBatch(db);
    lote.delete(doc(db, "clinicMembers", memberId));
    if (miembro) {
      anotarAcceso(lote, {
        accion: "elimino",
        objetivoUid: miembro.uid,
        objetivoNombre: miembro.nombre,
        objetivoCorreo: miembro.correo,
        rolAnterior: miembro.role,
      });
    }
    await lote.commit();
    if (miembro) {
      await deleteDoc(doc(db, `users/${miembro.clinicId}/recursos`, `ruid_${miembro.uid}`)).catch(() => {
        // El colaborador pudo no tener un recurso asociado (p. ej. si se creó antes de este cambio) — no es un error.
      });
    }
  };

  /** Crea un código nuevo y apaga el anterior (si lo había). Si por casualidad el código ya lo usa otra clínica,
   * Firestore rechaza el lote y se intenta con otro. */
  const generarCodigoUnionClinica = async (): Promise<string> => {
    if (!clinicUid) throw new Error("Sin clínica activa.");
    let ultimoError: unknown = null;
    for (let intento = 0; intento < 5; intento += 1) {
      const codigo = generarCodigoUnion();
      const lote = writeBatch(db);
      if (codigoUnion) lote.update(doc(db, "clinicCodigos", codigoUnion), { activo: false, clinicId: clinicUid });
      lote.set(doc(db, "clinicCodigos", codigo), { clinicId: clinicUid, activo: true, creadoPorUid: uid, creadoEl: new Date().toISOString() });
      try {
        await lote.commit();
        return codigo;
      } catch (err) {
        ultimoError = err;
      }
    }
    throw ultimoError instanceof Error ? ultimoError : new Error("No se pudo generar el código.");
  };

  const desactivarCodigoUnionClinica = async () => {
    if (!clinicUid || !codigoUnion) return;
    await updateDoc(doc(db, "clinicCodigos", codigoUnion), { activo: false });
  };

  /** Quita el acceso de inmediato pero conserva el registro: lo que esa persona firmó o capturó sigue siendo
   * suyo en el historial, y se puede reactivar. */
  const desactivarColaborador = async (memberId: string) => {
    const miembro = miembroPorId(memberId);
    if (!miembro || miembro.uid === clinicInfo?.ownerId) return;
    const lote = writeBatch(db);
    lote.update(doc(db, "clinicMembers", memberId), { status: "inactivo" });
    anotarAcceso(lote, { accion: "desactivo", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, rolAnterior: miembro.role });
    await lote.commit();
  };

  const reactivarColaborador = async (memberId: string) => {
    const miembro = miembroPorId(memberId);
    if (!miembro) return;
    const lote = writeBatch(db);
    lote.update(doc(db, "clinicMembers", memberId), { status: "active", aprobadoPorUid: uid, aprobadoEl: new Date().toISOString() });
    anotarAcceso(lote, { accion: "reactivo", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, rolNuevo: miembro.role });
    await lote.commit();
  };

  /** Una persona que pidió unirse con el código de la clínica queda "pendiente": el acceso empieza cuando un
   * administrador la aprueba aquí, eligiendo su rol. */
  const aprobarSolicitudUnion = async (memberId: string, rolAsignado: RolClinica) => {
    const miembro = miembroPorId(memberId);
    if (!miembro || miembro.status !== "pendiente") return;
    const lote = writeBatch(db);
    lote.update(doc(db, "clinicMembers", memberId), { status: "active", role: rolAsignado, aprobadoPorUid: uid, aprobadoEl: new Date().toISOString() });
    anotarAcceso(lote, { accion: "aprobo", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, rolNuevo: rolAsignado });
    await lote.commit();
  };

  const rechazarSolicitudUnion = async (memberId: string) => {
    const miembro = miembroPorId(memberId);
    if (!miembro || miembro.status !== "pendiente") return;
    const lote = writeBatch(db);
    lote.delete(doc(db, "clinicMembers", memberId));
    anotarAcceso(lote, { accion: "rechazo", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo });
    await lote.commit();
  };

  /** El dueño registrado le pasa la administración a otro administrador activo. La clínica conserva su
   * identidad (mismo id) y todos sus datos; solo cambia quién tiene el control de origen. */
  const transferirAdministracion = async (nuevoUid: string) => {
    exigirConexion("transferir la administración", enLineaAhora());
    if (!clinicUid || clinicInfo?.ownerId !== uid) return;
    const nuevo = colaboradoresActivos.find((m) => m.uid === nuevoUid && m.role === "admin");
    if (!nuevo) throw new Error("Solo se puede transferir a un administrador activo de la clínica.");
    const lote = writeBatch(db);
    lote.update(doc(db, "clinics", clinicUid), { ownerId: nuevoUid });
    anotarAcceso(lote, { accion: "transfirio_administracion", objetivoUid: nuevoUid, objetivoNombre: nuevo.nombre, objetivoCorreo: nuevo.correo });
    await lote.commit();
  };

  const actualizarRolColaborador = async (memberId: string, rol: RolClinica) => {
    const miembro = miembroPorId(memberId);
    if (!miembro || miembro.role === rol) return;
    const lote = writeBatch(db);
    lote.set(doc(db, "clinicMembers", memberId), { ...miembro, role: rol }, { merge: true });
    anotarAcceso(lote, { accion: "cambio_rol", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, rolAnterior: miembro.role, rolNuevo: rol });
    await lote.commit();
  };

  const actualizarWhatsappColaborador = async (memberId: string, whatsapp: string) => {
    const miembro = colaboradoresActivos.find((c) => `${c.clinicId}_${c.uid}` === memberId);
    if (!miembro) return;
    await setDoc(doc(db, "clinicMembers", memberId), { ...miembro, whatsapp }, { merge: true });
  };

  const actualizarNombreColaborador = async (memberId: string, nombre: string) => {
    const miembro = colaboradoresActivos.find((c) => `${c.clinicId}_${c.uid}` === memberId);
    if (!miembro) return;
    await setDoc(doc(db, "clinicMembers", memberId), { ...miembro, nombre }, { merge: true });
  };

  /** Solo actualiza el correo de contacto guardado en clinicMembers — no
   * cambia el correo real de inicio de sesión en Firebase Auth, que es lo
   * que de verdad determina el acceso. */
  const actualizarCorreoColaborador = async (memberId: string, correo: string) => {
    const miembro = colaboradoresActivos.find((c) => `${c.clinicId}_${c.uid}` === memberId);
    if (!miembro) return;
    await setDoc(doc(db, "clinicMembers", memberId), { ...miembro, correo }, { merge: true });
  };

  /** null o arreglo vacío = sin restricción (ve todos los calendarios). Un
   * arreglo con al menos un id limita a ese colaborador a solo esos
   * recursos — reforzado también en firestore.rules, no es solo un filtro
   * de interfaz. */
  const actualizarRecursosVisiblesColaborador = async (memberId: string, recursoIds: string[] | null) => {
    const miembro = colaboradoresActivos.find((c) => `${c.clinicId}_${c.uid}` === memberId);
    if (!miembro) return;
    await setDoc(
      doc(db, "clinicMembers", memberId),
      { ...miembro, recursosVisibles: recursoIds && recursoIds.length > 0 ? recursoIds : [] },
      { merge: true }
    );
  };

  /** Reemplaza los casos que puede ver un especialista externo. Se guarda junto con su registro en la bitácora. */
  const asignarCasosColaborador = async (memberId: string, casos: string[]) => {
    const miembro = miembroPorId(memberId);
    if (!miembro || miembro.role !== "especialista") return;
    const unicos = [...new Set(casos)];
    const lote = writeBatch(db);
    lote.set(doc(db, "clinicMembers", memberId), { ...miembro, casosAsignados: unicos }, { merge: true });
    anotarAcceso(lote, { accion: "asigno_casos", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, detalle: `${unicos.length} ${unicos.length === 1 ? "caso" : "casos"}` });
    await lote.commit();
  };

  const actualizarPermisosColaborador = async (memberId: string, cambios: { permisoCobros?: boolean; permisoClinico?: boolean }) => {
    const miembro = miembroPorId(memberId);
    if (!miembro) return;
    const descripcion = [
      cambios.permisoCobros !== undefined ? `cobros: ${cambios.permisoCobros ? "sí" : "no"}` : null,
      cambios.permisoClinico !== undefined ? `lo clínico: ${cambios.permisoClinico ? "sí" : "no"}` : null,
    ].filter(Boolean).join(", ");
    if (!descripcion) return;
    const lote = writeBatch(db);
    lote.set(doc(db, "clinicMembers", memberId), { ...miembro, ...cambios }, { merge: true });
    anotarAcceso(lote, { accion: "cambio_permisos", objetivoUid: miembro.uid, objetivoNombre: miembro.nombre, objetivoCorreo: miembro.correo, detalle: descripcion });
    await lote.commit();
  };

  if (!resolved) {
    if (esperandoConexion) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-app px-6 text-ink">
          <div role="status" className="max-w-sm space-y-3 text-center">
            <h1 className="text-lg font-semibold">Sin conexión</h1>
            <p className="text-sm text-ink/70">
              MO necesita internet para abrir tu clínica por primera vez en este dispositivo. En cuanto regrese la señal se abrirá sola.
            </p>
            <button
              type="button"
              onClick={reintentarResolucion}
              className="min-h-[44px] rounded-lg border border-accent/60 bg-accent/10 px-5 text-sm font-semibold text-accent transition-colors hover:bg-accent/20"
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-app text-ink/40">
        Cargando tu clínica…
      </div>
    );
  }

  // Pertenece a varias clínicas y ninguna quedó recordada/aplicada todavía
  // — se pide elegir ANTES de montar el resto de la app (nada bajo este
  // provider puede depender de un clinicUid parcial o adivinado). Fuera del
  // <PatientDataContext.Provider> a propósito: SelectorClinica no puede
  // depender de datos de una clínica que todavía no se sabe cuál es.
  if (necesitaSeleccion) {
    return (
      <SelectorClinica
        clinicas={membresiasDisponibles}
        onSeleccionar={seleccionarClinica}
        onCerrarSesion={onLogout}
      />
    );
  }

  return (
    <PatientDataContext.Provider
      value={{
        clinicUid,
        userEmail,
        // Un paciente fusionado dentro de otro (ver fusionarPacientes) nunca
        // se borra, pero tampoco debe volver a aparecer en ningún buscador o
        // listado — filtrarlo aquí, en el único punto de exposición, evita
        // tener que tocar cada componente que use `patients` uno por uno.
        patients: patients.filter((p) => !p.fusionadoEnId && !p.eliminadoEl),
        addPatient,
        updatePatient,
        importarPacientes,
        fusionarPacientes,
        presupuestosPorPaciente,
        setPresupuestosPaciente,
        pagosPorPaciente,
        setPagosPaciente,
        recetasPorPaciente,
        setRecetasPaciente,
        laboratoriosPorPaciente,
        setLaboratoriosPaciente,
        obtenerSolicitudLaboratorio,
        actualizarSolicitudLaboratorioDirecta,
        eliminarSolicitudLaboratorioDirecta,
        miUid: uid,
        notasEvolucionPorPaciente,
        estadoCargaNotasPorPaciente,
        cargarNotasPaciente,
        setNotasEvolucionPaciente,
        crearBorradorNota,
        acreditarAtencionEnCita,
        guardarBorradorNota,
        crearNotaAdministrativa,
        marcarListaParaRevision,
        firmarNota,
        agregarAclaracionNota,
        diagnosticosPorPaciente,
        setDiagnosticosPaciente,
        planTratamientoPorPaciente,
        setPlanTratamientoPaciente,
        vincularPresupuestoAPlan,
        devolucionesPorPaciente,
        devolucionesLog,
        registrarDevolucion,
        encolarDevolucion,
        cancelarDevolucion,
        corregirDevolucion,
        reconciliarSaldoPendiente,
        recalcularSaldosPendientes,
        quitarPresupuestosDeCitasNoAtendidas,
        unirPresupuestoDuplicado,
        revisarFinanzasContraPagos,
        resumenCobrosFallo,
        resumenCompletado,
        aplicarFinanzasRecalculadas,
        corregirControlPorError,
        restaurarDePapelera,
        eliminarPaciente,
        agregarFirmaRecepcionDevolucion,
        comparativasPorPaciente,
        setComparativasPaciente,
        membershipPlanes,
        setMembershipPlanes,
        laminas,
        setLaminas,
        depositos,
        setDepositos,
        articulosFaltantes,
        setArticulosFaltantes,
        articulosCaducidad,
        setArticulosCaducidad,
        centrosRadiodiagnostico,
        setCentrosRadiodiagnostico,
        laboratoriosDentales,
        setLaboratoriosDentales,
        pagosEliminados,
        setPagosEliminados,
        pagosRealizados,
        setPagosRealizados,
        saldosPendientes,
        laboratoriosPendientes,
        presupuestosPendientesDetalle,
        presupuestosCreadosDetalle,
        presupuestosLog,
        setPresupuestosLog,
        otsLog,
        setOtsLog,
        recetasLog,
        setRecetasLog,
        domiciliaciones,
        setDomiciliaciones,
        encuestas,
        setEncuestas,
        pendientes,
        setPendientes,
        promociones,
        setPromociones,
        aseguradoras,
        setAseguradoras,
        empresasRpbi,
        setEmpresasRpbi,
        contadores,
        setContadores,
        facturas,
        setFacturas,
        equipos,
        setEquipos,
        registrosEquipos,
        setRegistrosEquipos,
        ingenierosBiomedicos,
        setIngenierosBiomedicos,
        membresiasPorPaciente,
        activarMembresia,
        renovarMembresia,
        usarBeneficio,
        cancelarMembresia,
        personalAsistencia,
        setPersonalAsistencia,
        registrosAsistencia,
        marcarAsistencia,
        marcarLlegadaCita,
        marcarEstatusCita,
        procedimientos,
        setProcedimientos,
        importarCatalogoProcedimientos,
        importarListaPrecios,
        aplicarAjustePrecios,
        leerUltimoAjustePrecios,
        leerConfigAjustePrecios,
        guardarConfigAjustePrecios,
        leerRamasPropias,
        guardarRamasPropias,
        historiaClinicaTemplate,
        setHistoriaClinicaTemplate,
        historiaClinicaPorPaciente,
        setRespuestasHistoriaClinica,
        fotosPorPaciente,
        setFotosPaciente,
        consumirSiguienteFolioReceta,
        renumerarFoliosRecetas,
        cambiarMedicoReceta,
        catalogoMedicamentos,
        setCatalogoMedicamentos,
        recursos,
        setRecursos,
        citas,
        setCitas,
        gastos,
        setGastos,
        horario,
        setHorario,
        horarioCargado,
        confirmarHorario,
        vocabularioNotas,
        registrarPalabrasDeNota: (textoNota: string) =>
          setVocabularioNotas((prev) => ({ palabras: actualizarFrecuencias(prev.palabras, textoNota) })),
        perfilDoctor,
        setPerfilDoctor,
        perfilDoctorCargado,
        suscripcion,
        setSuscripcion,
        metas,
        setMetas,
        sedes,
        setSedes,
        balance,
        setBalance,
        cashbackConfig,
        setCashbackConfig,
        nombresDeDispositivos,
        setNombresDeDispositivos,
        cashbackMovimientos,
        setCashbackMovimientos,
        saldoCashbackDe,
        presupuestoGastos,
        setPresupuestoGastos,
        finanzas,
        estadisticas,
        regulacionSanitaria,
        setRegulacionSanitaria,
        formatosWhatsapp,
        setFormatosWhatsapp,
        contratoOrtodoncia,
        setContratoOrtodoncia,
        consentimientosConfig,
        setConsentimientosConfig,
        cargarDatosPaciente,
        navegacionExpediente,
        irAExpediente,
        consumirNavegacionExpediente,
        navegacionNuevaCita,
        sugerirNuevaCita,
        consumirNavegacionNuevaCita,
        solicitudNuevaCitaBlanco,
        abrirNuevaCitaDesdeInicio,
        consumirSolicitudNuevaCitaBlanco,
        guiaEnPasoCita,
        setGuiaEnPasoCita,
        dialogoNuevaCitaAbierto,
        setDialogoNuevaCitaAbierto,
        irAPagina,
        cambiosSinGuardar,
        setCambiosSinGuardar,
        ayudaContexto,
        setAyudaContexto,
        miRol: rol,
        misRecursosVisibles,
        actualizarRecursosVisiblesColaborador,
        puedeVerFinanzas: rol === "admin",
        puedeCobrar: rol === "admin" || misPermisos.permisoCobros,
        permisoClinico: misPermisos.permisoClinico,
        misCasosAsignados: misPermisos.casosAsignados,
        asignarCasosColaborador,
        actualizarPermisosColaborador,
        puedeEliminar: puedeEliminarConRol(rol),
        clinicInfo,
        setClinicInfo,
        confirmarSalirSinGuardar,
        registrarGuardadoParaSalir,
        pendingInvite,
        aceptarInvite,
        rechazarInvite,
        membresiasDisponibles,
        seleccionarClinica,
        colaboradoresActivos,
        colaboradoresInactivos,
        solicitudesUnion,
        bitacoraAcceso,
        esDuenoRegistrado: !!uid && clinicInfo?.ownerId === uid,
        codigoUnion,
        generarCodigoUnionClinica,
        desactivarCodigoUnionClinica,
        desactivarColaborador,
        reactivarColaborador,
        aprobarSolicitudUnion,
        rechazarSolicitudUnion,
        transferirAdministracion,
        invitacionesPendientes,
        invitarColaborador,
        eliminarInvitacion,
        actualizarWhatsappInvitacion,
        actualizarCorreoInvitacion,
        eliminarColaborador,
        actualizarRolColaborador,
        actualizarWhatsappColaborador,
        actualizarNombreColaborador,
        actualizarCorreoColaborador,
      }}
    >
      {children}
      {confirmacionSalida && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Cambios sin guardar">
          <div className="w-full max-w-sm rounded-2xl border border-edge/10 bg-modal p-6">
            <h3 className="text-base font-semibold text-ink">Cambios sin guardar</h3>
            <p className="mt-2 text-sm text-ink/70">{confirmacionSalida.mensaje}</p>
            {errorGuardarYSalir && <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">{errorGuardarYSalir}</p>}
            <div className="mt-6 flex flex-col gap-2">
              {guardadoParaSalirRef.current && (
                <button
                  onClick={() => {
                    const falta = guardadoParaSalirRef.current?.() ?? null;
                    if (falta) {
                      setErrorGuardarYSalir(falta);
                      return;
                    }
                    const { accion } = confirmacionSalida;
                    setConfirmacionSalida(null);
                    accion();
                  }}
                  className="w-full rounded-lg border border-accent/60 bg-accent/15 py-2.5 text-sm font-semibold text-accent transition-colors hover:bg-accent/25"
                >
                  Guardar y salir
                </button>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmacionSalida(null)}
                  className="flex-1 rounded-lg border border-edge/15 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    const { accion } = confirmacionSalida;
                    setConfirmacionSalida(null);
                    accion();
                  }}
                  className="flex-1 rounded-lg bg-danger py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
                >
                  Salir sin guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PatientDataContext.Provider>
  );
}

export function usePatientData() {
  const ctx = useContext(PatientDataContext);
  if (!ctx) throw new Error("usePatientData must be used within a PatientDataProvider");
  return ctx;
}
