/** Lógica de negocio de creación de interconsultas de MO Conecta — arma el
 * snapshot del paciente (nunca una referencia viva), el registro de
 * consentimiento inmutable, y la interconsulta en una sola transacción.
 * Nunca escrita directo por el cliente. */

import { randomUUID } from "node:crypto";
import { descripcionDeRadiografia, nombreCompartidoDeRadiografia } from "./radiografias";
import { descripcionDeDocumento, nombreCompartidoDeDocumento } from "./documentosPaciente";
import { dbAdmin, bucketAdmin } from "./firebaseAdmin";
import { ConectaError, aplicarRateLimit, esMiembroActivoDeClinica, nowISO, sinIndefinidos } from "./conectaServer";
import { construirResumenPacienteAutorizado } from "./resumenPacienteAutorizado";
import {
  VERSION_AVISO_PRIVACIDAD_CONECTA,
  type ConsentimientoInterconsulta,
  type Interconsulta,
  type TipoInterconsulta,
} from "./moConecta";
import { plantillaInicial, respuestasVacias, type HistoriaClinicaTemplate, type RespuestasHistoriaClinica } from "./historiaClinica";
import type { Patient } from "./patientData";
import {
  citasCompartibles,
  diagnosticosCompartibles,
  documentosCompartibles,
  fotosCompartibles,
  historiaClinicaCompartible,
  notasCompartibles,
  odontogramaCompartible,
  hallazgosOdontogramaCompartibles,
  valoracionDientesCompartible,
  planCompartible,
  textoConsentimientoSecciones,
  type ExpedienteCompartido,
  type SeccionCompartible,
} from "./expedienteCompartido";
import { sanearNombreArchivo, TAMANIO_MAXIMO_ARCHIVO_BYTES } from "./archivosConecta";
import type { DiagnosticoPaciente, NotaEvolucionAny } from "./notasEvolucion";
import type { PlanTratamientoItem } from "./planTratamiento";
import type { ArchivoInterconsulta } from "./moConecta";
import { rutaDatosClinica } from "@/lib/clinicaId";

export type CrearInterconsultaInput = {
  clinicaRemitenteId: string;
  pacienteId: string;
  especialidadSolicitada?: string;
  motivo?: string;
  preguntaClinica?: string;
  prioridad: "ordinaria" | "preferente" | "urgente";
  tipoInterconsulta: TipoInterconsulta;
  antecedentesAlertas?: string;
  destinatarioUid?: string;
  destinatarioClinicaId?: string;
  informacionMinima?: string;
  /** Partes del expediente a compartir — el servidor las lee de Firestore. */
  seccionesCompartidas?: SeccionCompartible[];
  consentimiento: {
    destinatarioTipo: "odontologo_registrado" | "clinica" | "invitacion";
    destinatarioId?: string;
    finalidad: string;
    informacionCompartida: string[];
  };
};

/** Foto fija de las partes del expediente elegidas, leídas directo de
 * Firestore con el Admin SDK (nunca lo que mande el cliente). Las fotos
 * clínicas se COPIAN a los archivos de la interconsulta. */
/** Separa los archivos del caso en los que son copias de fotos del expediente (las que se
 * actualizan o se quitan al compartir) y los que subió una persona (nunca se tocan). Las
 * fotos de casos anteriores a `origenPath` se reconocen por `fotosArchivoIds`. */
export function separarArchivosDeExpediente(archivos: ArchivoInterconsulta[], idsFotosPrevias: string[] = []) {
  const ids = new Set(idsFotosPrevias);
  const esCopia = (a: ArchivoInterconsulta) => Boolean(a.origenPath) || ids.has(a.id);
  return { otros: archivos.filter((a) => !esCopia(a)), deExpediente: archivos.filter(esCopia) };
}

/** Plantilla de historia clínica y respuestas del paciente, leídas con el Admin SDK. */
export async function cargarPlantillaYRespuestas(clinicaId: string, pacienteId: string) {
  const [templateSnap, respuestasSnap] = await Promise.all([
    dbAdmin.collection("users").doc(clinicaId).collection("config").doc("historiaClinicaTemplate").get(),
    dbAdmin.collection("users").doc(clinicaId).collection("pacientes").doc(pacienteId).collection("historiaClinica").doc("respuestas").get(),
  ]);
  const template = (templateSnap.exists ? templateSnap.data() : plantillaInicial) as HistoriaClinicaTemplate;
  const respuestas = (respuestasSnap.exists ? respuestasSnap.data() : respuestasVacias) as RespuestasHistoriaClinica;
  return { template, respuestas };
}

export async function construirExpedienteCompartido(args: {
  clinicaId: string;
  pacienteId: string;
  interconsultaId: string;
  remitenteUid: string;
  secciones: SeccionCompartible[];
  template: HistoriaClinicaTemplate;
  respuestas: RespuestasHistoriaClinica;
  ahora: string;
  /** Al ACTUALIZAR un caso que ya compartía: sus archivos actuales y los ids de fotos del
   * expediente de la versión anterior. Las fotos ya copiadas no se copian otra vez; las que
   * ya no corresponden se devuelven en `archivosQuitados` para que quien llama las borre. */
  archivosActuales?: ArchivoInterconsulta[];
  idsFotosPrevias?: string[];
}): Promise<{ expediente: ExpedienteCompartido; archivos: ArchivoInterconsulta[]; archivosQuitados: ArchivoInterconsulta[] }> {
  const { clinicaId, pacienteId, secciones, ahora } = args;
  const base = dbAdmin.collection("users").doc(clinicaId).collection("pacientes").doc(pacienteId);
  const lista = async <T,>(coleccion: string) =>
    (await base.collection(coleccion).get()).docs.map((d) => ({ ...(d.data() as T), id: d.id }));

  const expediente: ExpedienteCompartido = { secciones, generadoEl: ahora };
  const { otros, deExpediente } = separarArchivosDeExpediente(args.archivosActuales ?? [], args.idsFotosPrevias);
  let mantenidos: ArchivoInterconsulta[] = [];

  const necesitaDiagnosticos = secciones.includes("diagnosticos_plan") || secciones.includes("notas_evolucion");
  const diagnosticos = necesitaDiagnosticos ? await lista<DiagnosticoPaciente>("diagnosticos") : [];

  if (secciones.includes("historia_clinica")) {
    expediente.historiaClinica = historiaClinicaCompartible(args.template, args.respuestas);
    expediente.valoracionDientes = valoracionDientesCompartible(args.template, args.respuestas);
  }
  if (secciones.includes("diagnosticos_plan")) {
    expediente.diagnosticos = diagnosticosCompartibles(diagnosticos);
    expediente.planTratamiento = planCompartible(await lista<PlanTratamientoItem>("planTratamiento"));
  }
  if (secciones.includes("odontograma")) {
    expediente.odontograma = odontogramaCompartible(args.template, args.respuestas);
    expediente.odontogramaHallazgos = hallazgosOdontogramaCompartibles(args.template, args.respuestas);
  }
  if (secciones.includes("notas_evolucion")) {
    expediente.notas = notasCompartibles(await lista<NotaEvolucionAny>("notasEvolucion"), diagnosticos);
  }
  if (secciones.includes("citas")) {
    const citasSnap = await dbAdmin
      .collection("users")
      .doc(clinicaId)
      .collection("citas")
      .where("patientId", "==", pacienteId)
      .get();
    expediente.citas = citasCompartibles(
      citasSnap.docs.map((d) => d.data() as { fecha: string; horaInicio: string; estatus: string; tratamientos?: string[] })
    );
  }
  if (secciones.includes("fotos_radiografias") || secciones.includes("documentos")) {
    const fotosSnap = await base.collection("fotos").doc("datos").get();
    const datosFotos = (fotosSnap.exists ? fotosSnap.data() : {}) as Parameters<typeof fotosCompartibles>[0] &
      Parameters<typeof documentosCompartibles>[0];
    // Las fotos clínicas y los documentos se eligen por separado, pero viajan juntos como archivos del caso.
    const fotos: { id: string; path: string; name: string; fecha: string; esRadiografia?: boolean; esDocumento?: boolean; tipo?: string; nota?: string }[] = [
      ...(secciones.includes("fotos_radiografias") ? fotosCompartibles(datosFotos) : []),
      ...(secciones.includes("documentos") ? documentosCompartibles(datosFotos).map((d) => ({ ...d, esDocumento: true })) : []),
    ];
    for (const foto of fotos) {
      // Solo se copian objetos que de verdad cuelgan de ESTE paciente y son JPEG
      // dentro del límite — nunca una ruta arbitraria.
      if (!foto.path.startsWith(`${rutaDatosClinica(clinicaId)}/pacientes/${pacienteId}/fotos/`)) continue;
      // De las radiografías y los documentos viajan también el tipo y la nota (en el nombre y en la descripción del archivo).
      const conDetalles = Boolean(foto.esRadiografia || foto.esDocumento);
      const descripcion = foto.esRadiografia ? descripcionDeRadiografia(foto) : foto.esDocumento ? descripcionDeDocumento(foto) : undefined;
      const nombreDetallado = foto.esRadiografia
        ? nombreCompartidoDeRadiografia(foto)
        : foto.esDocumento
          ? nombreCompartidoDeDocumento(foto)
          : foto.name || "fotografia.jpg";
      const nombreVisible = sanearNombreArchivo(nombreDetallado);
      const yaCopiada = deExpediente.find((a) => a.origenPath === foto.path);
      if (yaCopiada) {
        // Si después se le cambió el tipo o la nota, la copia del colega se pone al día.
        if (conDetalles) {
          const { descripcion: _anterior, ...resto } = yaCopiada;
          mantenidos.push(sinIndefinidos({ ...resto, nombreOriginalSaneado: nombreVisible, descripcion }));
        } else {
          mantenidos.push(yaCopiada);
        }
        continue;
      }
      try {
        const origen = bucketAdmin.file(foto.path);
        const [meta] = await origen.getMetadata();
        const tamanio = Number(meta.size ?? 0);
        if (!String(meta.contentType ?? "").startsWith("image/jpeg") || tamanio <= 0 || tamanio > TAMANIO_MAXIMO_ARCHIVO_BYTES) continue;
        const archivoId = randomUUID();
        const destino = `interconsultas/${args.interconsultaId}/archivos/${archivoId}.jpg`;
        await origen.copy(bucketAdmin.file(destino));
        mantenidos.push(
          sinIndefinidos({
            id: archivoId,
            nombreOriginalSaneado: nombreVisible,
            descripcion,
            storagePath: destino,
            mimeType: "image/jpeg",
            tamanioBytes: tamanio,
            categoriaClinica: foto.esRadiografia ? ("radiografia" as const) : foto.esDocumento ? ("documento" as const) : ("fotografia" as const),
            subidoPorUid: args.remitenteUid,
            fecha: ahora,
            origenPath: foto.path,
          })
        );
      } catch (err) {
        console.error("No se pudo copiar una fotografía a la interconsulta", err);
      }
    }
    expediente.fotosArchivoIds = mantenidos.map((a) => a.id);
  } else {
    mantenidos = [];
  }
  const archivosQuitados = deExpediente.filter((a) => !mantenidos.some((m) => m.id === a.id));
  return { expediente, archivos: [...otros, ...mantenidos], archivosQuitados };
}

export async function crearInterconsulta(remitenteUid: string, input: CrearInterconsultaInput): Promise<Interconsulta> {
  const esMiembro = await esMiembroActivoDeClinica(remitenteUid, input.clinicaRemitenteId);
  if (!esMiembro) throw new ConectaError(403, "No perteneces a esa clínica.");
  if (!(await aplicarRateLimit(`interconsulta_crear_${remitenteUid}`, 60, 60))) {
    throw new ConectaError(429, "Demasiados casos enviados seguidos — espera unos minutos.");
  }

  const pacienteSnap = await dbAdmin
    .collection("users")
    .doc(input.clinicaRemitenteId)
    .collection("pacientes")
    .doc(input.pacienteId)
    .get();
  if (!pacienteSnap.exists) throw new ConectaError(404, "No existe ese paciente en tu clínica.");
  const paciente = pacienteSnap.data() as Patient;

  const { template, respuestas } = await cargarPlantillaYRespuestas(input.clinicaRemitenteId, input.pacienteId);

  const resumenPaciente = construirResumenPacienteAutorizado(paciente, template, respuestas, input.informacionMinima);

  const ahora = nowISO();
  const interconsultaRef = dbAdmin.collection("interconsultas").doc();
  const secciones = Array.from(new Set(input.seccionesCompartidas ?? []));
  const compartido = secciones.length
    ? await construirExpedienteCompartido({
        clinicaId: input.clinicaRemitenteId,
        pacienteId: input.pacienteId,
        interconsultaId: interconsultaRef.id,
        remitenteUid,
        secciones,
        template,
        respuestas,
        ahora,
      })
    : null;
  const consentimientoRef = dbAdmin.collection("consentimientosInterconsulta").doc();
  const consentimiento: ConsentimientoInterconsulta = sinIndefinidos({
    id: consentimientoRef.id,
    pacienteId: input.pacienteId,
    clinicaId: input.clinicaRemitenteId,
    odontologoUid: remitenteUid,
    destinatarioTipo: input.consentimiento.destinatarioTipo,
    destinatarioId: input.consentimiento.destinatarioId,
    finalidad: input.consentimiento.finalidad,
    // Lo que el paciente autoriza queda por escrito, incluidas las partes
    // del expediente elegidas.
    informacionCompartida: [
      ...input.consentimiento.informacionCompartida,
      ...textoConsentimientoSecciones(secciones),
    ].slice(0, 30),
    fecha: ahora,
    metodoAceptacion: "checkbox_activo",
    registradoPor: remitenteUid,
    versionAvisoPrivacidad: VERSION_AVISO_PRIVACIDAD_CONECTA,
    estado: "vigente",
  });

  const participantesAutorizados = [remitenteUid];
  if (input.destinatarioUid) participantesAutorizados.push(input.destinatarioUid);

  const interconsulta: Interconsulta = sinIndefinidos({
    id: interconsultaRef.id,
    clinicaRemitenteId: input.clinicaRemitenteId,
    odontologoRemitenteUid: remitenteUid,
    pacienteId: input.pacienteId,
    resumenPaciente,
    expedienteCompartido: compartido?.expediente,
    compartirExpediente: compartido ? { activo: true, secciones, actualizadoEl: ahora } : undefined,
    destinatarioUid: input.destinatarioUid,
    destinatarioClinicaId: input.destinatarioClinicaId,
    tipoInterconsulta: input.tipoInterconsulta,
    especialidadSolicitada: input.especialidadSolicitada,
    motivo: input.motivo,
    preguntaClinica: input.preguntaClinica,
    prioridad: input.prioridad,
    antecedentesAlertas: input.antecedentesAlertas,
    archivos: compartido?.archivos ?? [],
    consentimientoId: consentimientoRef.id,
    estado: "sent",
    historialEstados: [{ estado: "sent", fecha: ahora, uid: remitenteUid }],
    participantesAutorizados,
    creadoEl: ahora,
    actualizadoEl: ahora,
  });

  const batch = dbAdmin.batch();
  batch.set(consentimientoRef, consentimiento);
  batch.set(interconsultaRef, interconsulta);
  await batch.commit();

  return interconsulta;
}
