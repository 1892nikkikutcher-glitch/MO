/** Lógica de negocio de invitaciones de MO Conecta — crear, resolver
 * públicamente (sin datos clínicos) y reclamar. Nunca escrita/leída directo
 * por el cliente (§3/§4 del plan: `invitacionesConecta` es `if false` total). */

import { FieldValue } from "firebase-admin/firestore";
import { dbAdmin } from "./firebaseAdmin";
import { ConectaError, aplicarRateLimit, nowISO, sinIndefinidos } from "./conectaServer";
import { hashToken } from "./tokenHashServer";
import {
  aprobadorDeSolicitud,
  coincideIdentidad,
  existeInvitacionActivaDuplicada,
  fechaVencimientoInvitacion,
  fechaVencimientoSolicitudAcceso,
  generarTokenInvitacion,
  invitacionVencida,
  normalizarCorreo,
  type CanalInvitacion,
  type InvitacionConecta,
  type SolicitudAcceso,
} from "./invitacionesConecta";
import { nuevaNotificacion, refNotificacion } from "./conectaNotificaciones";
import { idNotificacion } from "./notificacionesConecta";
import type { Interconsulta } from "./moConecta";

export type CrearInvitacionInput = {
  interconsultaId: string;
  destinatarioNombre?: string;
  /** Opcional — sin él, la invitación solo puede enviarse por WhatsApp
   * (nunca se guarda ese número aquí, solo se usa del lado del cliente
   * para armar el mensaje) y todo reclamo exige aprobación manual. */
  destinatarioCorreo?: string;
  grupoId?: string;
  canal: CanalInvitacion;
};

async function obtenerInterconsultaComoParticipante(uid: string, interconsultaId: string): Promise<Interconsulta> {
  const snap = await dbAdmin.collection("interconsultas").doc(interconsultaId).get();
  if (!snap.exists) throw new ConectaError(404, "No existe esa interconsulta.");
  const interconsulta = snap.data() as Interconsulta;
  if (!interconsulta.participantesAutorizados.includes(uid)) {
    throw new ConectaError(403, "No tienes acceso a esa interconsulta.");
  }
  return interconsulta;
}

export async function crearInvitacion(
  remitenteUid: string,
  input: CrearInvitacionInput,
  opciones: { reemplazaActivas?: boolean } = {}
): Promise<{ id: string; tokenCrudo: string; venceEl: string }> {
  const permitido = await aplicarRateLimit(`invitacion_crear_${remitenteUid}`, 20, 60);
  if (!permitido) throw new ConectaError(429, "Demasiadas invitaciones creadas — intenta de nuevo más tarde.");

  const interconsulta = await obtenerInterconsultaComoParticipante(remitenteUid, input.interconsultaId);

  const existentesSnap = await dbAdmin
    .collection("invitacionesConecta")
    .where("interconsultaId", "==", input.interconsultaId)
    .get();
  const existentes = existentesSnap.docs.map((d) => d.data() as InvitacionConecta);
  // Al reenviar, la invitación activa de antes se reemplaza (se cancela abajo), así que no cuenta como duplicada.
  if (!opciones.reemplazaActivas && existeInvitacionActivaDuplicada(existentes, input.interconsultaId, input.destinatarioCorreo)) {
    throw new ConectaError(409, "Ya existe una invitación activa para este destinatario en este caso.");
  }

  const perfilSnap = await dbAdmin.collection("perfilesProfesionalesPublicos").doc(remitenteUid).get();
  const remitenteNombre = (perfilSnap.exists ? (perfilSnap.data()?.nombreCompleto as string) : "") || "Un colega";

  const tokenCrudo = generarTokenInvitacion();
  const ahora = new Date();
  const ref = dbAdmin.collection("invitacionesConecta").doc();
  const invitacion: InvitacionConecta = sinIndefinidos({
    id: ref.id,
    tokenHash: hashToken(tokenCrudo),
    remitenteUid,
    remitenteClinicaId: interconsulta.clinicaRemitenteId,
    remitenteNombre,
    destinatarioNombre: input.destinatarioNombre,
    destinatarioCorreoNormalizado: input.destinatarioCorreo ? normalizarCorreo(input.destinatarioCorreo) : undefined,
    interconsultaId: input.interconsultaId,
    grupoId: input.grupoId,
    canal: input.canal,
    creadoEl: ahora.toISOString(),
    venceEl: fechaVencimientoInvitacion(ahora),
    maxUsos: 1,
    usosActuales: 0,
    estado: "activa",
  });
  await ref.set(invitacion);

  if (opciones.reemplazaActivas) {
    // Recién con la nueva ya guardada se apagan las anteriores: si algo fallara antes, el enlace viejo sigue sirviendo.
    const anteriores = existentesSnap.docs.filter((d) => (d.data() as InvitacionConecta).estado === "activa");
    await Promise.all(anteriores.map((d) => d.ref.update({ estado: "cancelada" })));
  }

  return { id: ref.id, tokenCrudo, venceEl: invitacion.venceEl };
}

/** Reenvía un caso que sigue pendiente de aceptar: genera un enlace NUEVO con los mismos datos del colega
 * (el enlace crudo no se puede recuperar porque solo se guarda su hash) y deja sin efecto el anterior, así
 * nunca hay dos enlaces vivos del mismo caso. Solo quien envió el caso, y solo mientras ningún colega de MO
 * lo haya tomado. */
export async function reenviarInvitacion(
  remitenteUid: string,
  interconsultaId: string
): Promise<{ id: string; tokenCrudo: string; venceEl: string; destinatarioNombre: string | null; destinatarioCorreo: string | null }> {
  const interconsulta = await obtenerInterconsultaComoParticipante(remitenteUid, interconsultaId);
  if (interconsulta.odontologoRemitenteUid !== remitenteUid) {
    throw new ConectaError(403, "Solo quien envió el caso puede reenviarlo.");
  }
  if (interconsulta.destinatarioUid) {
    throw new ConectaError(409, "Este caso ya lo tiene un colega en MO: avísale por WhatsApp desde el caso.");
  }
  if (interconsulta.estado !== "sent") {
    throw new ConectaError(409, "Este caso ya no está pendiente de aceptar.");
  }

  const snap = await dbAdmin.collection("invitacionesConecta").where("interconsultaId", "==", interconsultaId).get();
  const propias = snap.docs
    .map((d) => d.data() as InvitacionConecta)
    .filter((i) => i.remitenteUid === remitenteUid)
    .sort((a, b) => b.creadoEl.localeCompare(a.creadoEl));
  const ultima = propias[0];

  const nueva = await crearInvitacion(
    remitenteUid,
    {
      interconsultaId,
      destinatarioNombre: ultima?.destinatarioNombre,
      destinatarioCorreo: ultima?.destinatarioCorreoNormalizado,
      grupoId: ultima?.grupoId,
      canal: "whatsapp",
    },
    { reemplazaActivas: true }
  );
  return {
    ...nueva,
    destinatarioNombre: ultima?.destinatarioNombre ?? null,
    destinatarioCorreo: ultima?.destinatarioCorreoNormalizado ?? null,
  };
}

export type ResumenInvitacionDeCaso = {
  destinatarioNombre: string | null;
  destinatarioCorreo: string | null;
  canal: string;
  estado: "activa" | "reclamada" | "vencida" | "cancelada";
  creadoEl: string;
  venceEl: string;
};

/** A quién se invitó, por caso — SOLO las invitaciones que creó este mismo
 * usuario (nunca las de otro remitente) para que su pestaña de MO Conecta del
 * paciente diga con qué colega se compartió el expediente aunque ese colega
 * todavía no haya aceptado (no tiene destinatarioUid). Devuelve la invitación
 * más reciente de cada caso. */
export async function resumenInvitacionesDeCasos(
  remitenteUid: string,
  interconsultaIds: string[]
): Promise<Record<string, ResumenInvitacionDeCaso>> {
  const ids = new Set(interconsultaIds.slice(0, 50));
  if (ids.size === 0) return {};
  const snap = await dbAdmin.collection("invitacionesConecta").where("remitenteUid", "==", remitenteUid).get();
  const resultado: Record<string, ResumenInvitacionDeCaso> = {};
  snap.docs
    .map((d) => d.data() as InvitacionConecta)
    .filter((i) => ids.has(i.interconsultaId))
    .sort((a, b) => a.creadoEl.localeCompare(b.creadoEl))
    .forEach((i) => {
      resultado[i.interconsultaId] = {
        destinatarioNombre: i.destinatarioNombre ?? null,
        destinatarioCorreo: i.destinatarioCorreoNormalizado ?? null,
        canal: i.canal,
        estado: i.estado === "activa" && invitacionVencida(i) ? "vencida" : i.estado,
        creadoEl: i.creadoEl,
        venceEl: i.venceEl,
      };
    });
  return resultado;
}

/** Vista pública (sin sesión) por token — SOLO datos genéricos, nunca
 * clínicos (§4/§5 del plan). */
export async function obtenerInvitacionPublica(tokenCrudo: string) {
  const tokenHash = hashToken(tokenCrudo);
  const snap = await dbAdmin.collection("invitacionesConecta").where("tokenHash", "==", tokenHash).limit(1).get();
  if (snap.empty) throw new ConectaError(404, "Invitación no encontrada.");
  const invitacion = snap.docs[0].data() as InvitacionConecta;

  const vencida = invitacion.estado === "activa" && invitacionVencida(invitacion);
  const estadoEfectivo = vencida ? "vencida" : invitacion.estado;

  return {
    remitenteNombre: invitacion.remitenteNombre,
    destinatarioNombre: invitacion.destinatarioNombre ?? null,
    canal: invitacion.canal,
    estado: estadoEfectivo,
  };
}

export type ReclamarInvitacionResultado = (
  | { tipo: "acceso_otorgado"; interconsultaId: string }
  | { tipo: "solicitud_creada"; interconsultaId: string; solicitudId: string }
  /** Quien debía decidir ya rechazó la solicitud de esta cuenta para este caso: no se vuelve a pedir en automático. */
  | { tipo: "solicitud_rechazada"; interconsultaId: string; solicitudId: string }
) & {
  /** Otros casos enviados juntos que se procesaron con este mismo enlace. */
  adicionales?: number;
};

export async function reclamarInvitacion(
  uid: string,
  correoVerificado: string | undefined,
  emailVerificado: boolean,
  tokenCrudo: string
): Promise<ReclamarInvitacionResultado> {
  const permitido = await aplicarRateLimit(`invitacion_reclamar_${uid}`, 30, 60);
  if (!permitido) throw new ConectaError(429, "Demasiados intentos — intenta de nuevo más tarde.");

  if (!emailVerificado) {
    throw new ConectaError(403, "Verifica tu correo electrónico antes de reclamar esta invitación.");
  }

  const tokenHash = hashToken(tokenCrudo);
  const invitacionQuery = await dbAdmin.collection("invitacionesConecta").where("tokenHash", "==", tokenHash).limit(1).get();
  if (invitacionQuery.empty) throw new ConectaError(404, "Invitación no encontrada.");
  const invitacionRef = invitacionQuery.docs[0].ref;
  const primera = invitacionQuery.docs[0].data() as InvitacionConecta;

  // Hermanas: las invitaciones que el MISMO remitente creó junto con esta (mismo
  // grupo) — aceptar un enlace abre todos esos casos.
  let hermanasRefs: FirebaseFirestore.DocumentReference[] = [];
  if (primera.grupoId) {
    const grupo = await dbAdmin.collection("invitacionesConecta").where("grupoId", "==", primera.grupoId).get();
    hermanasRefs = grupo.docs
      .filter((d) => d.id !== invitacionRef.id && (d.data() as InvitacionConecta).remitenteUid === primera.remitenteUid)
      .map((d) => d.ref);
  }

  const resultado = await dbAdmin.runTransaction(async (tx) => {
    // Todas las lecturas primero (Firestore no permite leer después de escribir).
    const lecturas = await Promise.all(
      [invitacionRef, ...hermanasRefs].map(async (invRef) => {
        const invitacion = (await tx.get(invRef)).data() as InvitacionConecta;
        const interconsultaRef = dbAdmin.collection("interconsultas").doc(invitacion.interconsultaId);
        const interconsultaSnap = await tx.get(interconsultaRef);
        // Un solo campo en el where (sin índice compuesto): en la práctica son 0 o 1 documentos por uid.
        const solicitudes = await tx.get(interconsultaRef.collection("solicitudesAcceso").where("solicitanteUid", "==", uid));
        const propias = solicitudes.docs.map((d) => d.data() as SolicitudAcceso);
        return {
          invRef,
          invitacion,
          interconsultaRef,
          interconsulta: interconsultaSnap.exists ? (interconsultaSnap.data() as Interconsulta) : null,
          solicitudPendiente: propias.find((s) => s.estado === "pendiente"),
          // La más reciente que ya rechazaron: mientras siga así, abrir el enlace otra vez no insiste.
          solicitudRechazada: propias
            .filter((s) => s.estado === "rechazada")
            .sort((a, b) => (b.resueltoEl ?? b.creadoEl).localeCompare(a.resueltoEl ?? a.creadoEl))[0],
        };
      })
    );

    const [principal, ...hermanas] = lecturas;
    if (principal.invitacion.estado !== "activa") throw new ConectaError(410, "Esta invitación ya no está disponible.");
    if (invitacionVencida(principal.invitacion)) throw new ConectaError(410, "Esta invitación venció.");
    if (principal.invitacion.usosActuales >= principal.invitacion.maxUsos) throw new ConectaError(410, "Esta invitación ya fue utilizada.");
    if (!principal.interconsulta) throw new ConectaError(404, "El caso de esta invitación ya no existe.");

    const ahora = nowISO();
    const procesar = (l: (typeof lecturas)[number]) => {
      const interconsulta = l.interconsulta as Interconsulta;
      const identidadCoincide = coincideIdentidad(l.invitacion.destinatarioCorreoNormalizado, correoVerificado, emailVerificado);

      if (identidadCoincide) {
        const participantes = interconsulta.participantesAutorizados.includes(uid)
          ? interconsulta.participantesAutorizados
          : [...interconsulta.participantesAutorizados, uid];
        tx.set(
          l.interconsultaRef,
          sinIndefinidos({
            participantesAutorizados: participantes,
            destinatarioUid: interconsulta.destinatarioUid ?? uid,
            fuenteInvitacion: "invitacion_enlace",
            invitacionId: l.invitacion.id,
            colegaSeUnioEl: ahora,
            actualizadoEl: ahora,
          }),
          { merge: true }
        );
        tx.set(l.invRef, { estado: "reclamada", usosActuales: FieldValue.increment(1) }, { merge: true });
        return { tipo: "acceso_otorgado" as const, interconsultaId: l.invitacion.interconsultaId };
      }

      // A diferencia del acceso otorgado, un correo que NO coincide nunca marca la
      // invitación como "reclamada" ni cuenta como uso — no se otorgó ningún acceso
      // real, así que quemar el único uso dejaría sin forma de reintentar a quien se
      // equivocó de cuenta. La invitación sigue "activa" hasta que alguien la reclame
      // de verdad o venza por fecha.
      // Ya aprobada antes (o ya es parte del caso, p. ej. quien lo envió abre su propio enlace): no hay nada que pedir.
      if (interconsulta.participantesAutorizados.includes(uid)) {
        return { tipo: "acceso_otorgado" as const, interconsultaId: l.invitacion.interconsultaId };
      }
      if (l.solicitudPendiente) {
        return { tipo: "solicitud_creada" as const, interconsultaId: l.invitacion.interconsultaId, solicitudId: l.solicitudPendiente.id };
      }
      if (l.solicitudRechazada) {
        return { tipo: "solicitud_rechazada" as const, interconsultaId: l.invitacion.interconsultaId, solicitudId: l.solicitudRechazada.id };
      }
      const solicitudRef = l.interconsultaRef.collection("solicitudesAcceso").doc();
      // Quien decide es la cuenta que envió el caso, por identificador (nunca por nombre), fijada aquí en el servidor.
      const aprobadorUid = interconsulta.odontologoRemitenteUid;
      const solicitud: SolicitudAcceso = {
        id: solicitudRef.id,
        solicitanteUid: uid,
        identidadVerificadaUsada: correoVerificado ? normalizarCorreo(correoVerificado) : "",
        aprobadorUid,
        estado: "pendiente",
        creadoEl: ahora,
        venceEl: fechaVencimientoSolicitudAcceso(),
      };
      tx.set(solicitudRef, solicitud);
      // El aviso para quien decide se escribe en la MISMA transacción que la solicitud: no puede quedar una sin la otra,
      // y su id depende de la solicitud, así que reabrir el enlace nunca lo duplica.
      const aviso = nuevaNotificacion(aprobadorUid, "acceso_solicitado", l.invitacion.interconsultaId, solicitudRef.id, ahora);
      tx.set(aviso.ref, aviso.datos);
      tx.set(l.interconsultaRef.collection("eventos").doc(), {
        tipo: "solicitud_acceso_creada",
        fecha: ahora,
        uid,
        solicitudId: solicitudRef.id,
      });
      return { tipo: "solicitud_creada" as const, interconsultaId: l.invitacion.interconsultaId, solicitudId: solicitudRef.id };
    };

    const resultadoPrincipal = procesar(principal);
    // Las hermanas que ya no estén disponibles simplemente se omiten.
    const utiles = hermanas.filter(
      (h) =>
        h.interconsulta &&
        h.invitacion.estado === "activa" &&
        !invitacionVencida(h.invitacion) &&
        h.invitacion.usosActuales < h.invitacion.maxUsos
    );
    utiles.forEach(procesar);
    return { ...resultadoPrincipal, adicionales: utiles.length } as ReclamarInvitacionResultado;
  });

  return resultado;
}

export async function resolverSolicitudAcceso(
  resolutorUid: string,
  interconsultaId: string,
  solicitudId: string,
  accion: "aprobar" | "rechazar"
): Promise<void> {
  const interconsultaRef = dbAdmin.collection("interconsultas").doc(interconsultaId);
  const solicitudRef = interconsultaRef.collection("solicitudesAcceso").doc(solicitudId);

  // Todo en una transacción: dos pulsaciones seguidas (o dos pestañas) no pueden decidir dos veces ni dejar el aviso
  // de quien pidió acceso a medias.
  await dbAdmin.runTransaction(async (tx) => {
    const interconsultaSnap = await tx.get(interconsultaRef);
    if (!interconsultaSnap.exists) throw new ConectaError(404, "No existe esa interconsulta.");
    const interconsulta = interconsultaSnap.data() as Interconsulta;
    if (!interconsulta.participantesAutorizados.includes(resolutorUid)) {
      throw new ConectaError(403, "No tienes acceso a esa interconsulta.");
    }

    const solicitudSnap = await tx.get(solicitudRef);
    if (!solicitudSnap.exists) throw new ConectaError(404, "No existe esa solicitud de acceso.");
    const solicitud = solicitudSnap.data() as SolicitudAcceso;
    // Ser parte del caso no basta: decide solo la cuenta asignada como aprobadora (la que envió el caso).
    if (aprobadorDeSolicitud(solicitud, interconsulta) !== resolutorUid) {
      throw new ConectaError(403, "Esta solicitud la decide quien envió el caso.");
    }
    if (solicitud.estado !== "pendiente") throw new ConectaError(409, "Esta solicitud ya fue resuelta.");

    const avisoDeDecisionRef = refNotificacion(resolutorUid, idNotificacion("acceso_solicitado", solicitudId));
    const avisoDeDecision = await tx.get(avisoDeDecisionRef);

    const ahora = nowISO();
    const aprobar = accion === "aprobar";
    tx.set(
      solicitudRef,
      { estado: aprobar ? "aprobada" : "rechazada", resueltoEl: ahora, resueltoPorUid: resolutorUid },
      { merge: true }
    );
    // Aprobar solo suma a esta persona a ESTA interconsulta; lo que pueda ver o hacer dentro lo siguen fijando las reglas de siempre.
    if (aprobar && !interconsulta.participantesAutorizados.includes(solicitud.solicitanteUid)) {
      tx.set(
        interconsultaRef,
        { participantesAutorizados: [...interconsulta.participantesAutorizados, solicitud.solicitanteUid], actualizadoEl: ahora },
        { merge: true }
      );
    }
    // Quien tenía que decidir ya lo hizo: su aviso queda leído aunque haya resuelto desde la sala del caso.
    if (avisoDeDecision.exists) tx.set(avisoDeDecisionRef, { leida: true, leidaEl: ahora }, { merge: true });

    const respuesta = nuevaNotificacion(
      solicitud.solicitanteUid,
      aprobar ? "acceso_aprobado" : "acceso_rechazado",
      interconsultaId,
      solicitudId,
      ahora
    );
    tx.set(respuesta.ref, respuesta.datos);
    tx.set(interconsultaRef.collection("eventos").doc(), {
      tipo: aprobar ? "solicitud_acceso_aprobada" : "solicitud_acceso_rechazada",
      fecha: ahora,
      uid: resolutorUid,
      solicitudId,
      solicitanteUid: solicitud.solicitanteUid,
    });
  });
}

export type DetalleSolicitudAcceso = {
  id: string;
  interconsultaId: string;
  estado: SolicitudAcceso["estado"];
  creadoEl: string;
  resueltoEl: string | null;
  /** Nombre del perfil profesional de esa cuenta (o el de su cuenta de acceso); null si no tiene ninguno. */
  solicitanteNombre: string | null;
  /** El correo verificado con el que pidió acceso. */
  solicitanteCorreo: string;
  /** true si quien consulta es quien debe decidir y la solicitud sigue pendiente. */
  puedeDecidir: boolean;
};

type CuentaDeAcceso = { displayName?: string | null; email?: string | null };

/** Lo que ve quien debe decidir (o quien pidió) de una solicitud: nombre y correo verificado de quien pidió acceso y su
 * estado. Nada clínico: ni paciente ni motivo del caso. Cualquier otra cuenta recibe 403. La identidad de quien pidió
 * se resuelve SIEMPRE por su uid, jamás por coincidencia de nombres. */
export async function detalleSolicitudAcceso(
  uid: string,
  interconsultaId: string,
  solicitudId: string,
  leerCuenta: (uid: string) => Promise<CuentaDeAcceso | null>
): Promise<DetalleSolicitudAcceso> {
  const interconsultaRef = dbAdmin.collection("interconsultas").doc(interconsultaId);
  const [interconsultaSnap, solicitudSnap] = await Promise.all([
    interconsultaRef.get(),
    interconsultaRef.collection("solicitudesAcceso").doc(solicitudId).get(),
  ]);
  if (!interconsultaSnap.exists || !solicitudSnap.exists) throw new ConectaError(404, "No existe esa solicitud de acceso.");
  const interconsulta = interconsultaSnap.data() as Interconsulta;
  const solicitud = solicitudSnap.data() as SolicitudAcceso;

  const esAprobador = aprobadorDeSolicitud(solicitud, interconsulta) === uid;
  if (!esAprobador && solicitud.solicitanteUid !== uid) {
    throw new ConectaError(403, "No tienes acceso a esa solicitud.");
  }

  const perfilSnap = await dbAdmin.collection("perfilesProfesionalesPublicos").doc(solicitud.solicitanteUid).get();
  const nombrePerfil = perfilSnap.exists ? ((perfilSnap.data()?.nombreCompleto as string | undefined) ?? "").trim() : "";
  const cuenta = nombrePerfil ? null : await leerCuenta(solicitud.solicitanteUid).catch(() => null);
  return {
    id: solicitud.id,
    interconsultaId,
    estado: solicitud.estado,
    creadoEl: solicitud.creadoEl,
    resueltoEl: solicitud.resueltoEl ?? null,
    solicitanteNombre: nombrePerfil || cuenta?.displayName?.trim() || null,
    solicitanteCorreo: solicitud.identidadVerificadaUsada,
    puedeDecidir: esAprobador && solicitud.estado === "pendiente",
  };
}

export type EstadoDeInvitacionParaCuenta = {
  /** ninguna: todavía no pidió nada · pendiente · aprobada (ya es parte del caso) · rechazada. */
  estado: "ninguna" | "pendiente" | "aprobada" | "rechazada";
  /** Caso al que lleva el enlace (el principal). */
  interconsultaId: string | null;
  /** Cuántos casos del mismo envío ya están abiertos / siguen pendientes para esta cuenta. */
  abiertos: number;
  pendientes: number;
  total: number;
};

/** Qué pasó con esta cuenta y este enlace, SIN crear ni cambiar nada — para que la pantalla del enlace refleje el
 * resultado al volver a abrirla. Considera los casos enviados juntos con el mismo enlace. */
export async function estadoDeInvitacionParaCuenta(uid: string, tokenCrudo: string): Promise<EstadoDeInvitacionParaCuenta> {
  const query = await dbAdmin.collection("invitacionesConecta").where("tokenHash", "==", hashToken(tokenCrudo)).limit(1).get();
  if (query.empty) throw new ConectaError(404, "Invitación no encontrada.");
  const principal = query.docs[0].data() as InvitacionConecta;

  let invitaciones: InvitacionConecta[] = [principal];
  if (principal.grupoId) {
    const grupo = await dbAdmin.collection("invitacionesConecta").where("grupoId", "==", principal.grupoId).get();
    const hermanas = grupo.docs
      .map((d) => d.data() as InvitacionConecta)
      .filter((i) => i.id !== principal.id && i.remitenteUid === principal.remitenteUid);
    invitaciones = [principal, ...hermanas];
  }

  let abiertos = 0;
  let pendientes = 0;
  let rechazadas = 0;
  let estadoPrincipal: EstadoDeInvitacionParaCuenta["estado"] = "ninguna";
  for (const inv of invitaciones) {
    const ref = dbAdmin.collection("interconsultas").doc(inv.interconsultaId);
    const snap = await ref.get();
    if (!snap.exists) continue;
    const interconsulta = snap.data() as Interconsulta;
    let estado: EstadoDeInvitacionParaCuenta["estado"] = "ninguna";
    if (interconsulta.participantesAutorizados.includes(uid)) {
      estado = "aprobada";
    } else {
      const solicitudes = await ref.collection("solicitudesAcceso").where("solicitanteUid", "==", uid).get();
      const propias = solicitudes.docs.map((d) => d.data() as SolicitudAcceso);
      if (propias.some((s) => s.estado === "pendiente")) estado = "pendiente";
      else if (propias.some((s) => s.estado === "rechazada")) estado = "rechazada";
    }
    if (estado === "aprobada") abiertos++;
    else if (estado === "pendiente") pendientes++;
    else if (estado === "rechazada") rechazadas++;
    if (inv.id === principal.id) estadoPrincipal = estado;
  }

  // Lo más relevante de todo el envío: si algo ya se abrió, eso; si no, lo pendiente; si no, el rechazo.
  const estado: EstadoDeInvitacionParaCuenta["estado"] =
    abiertos > 0 ? "aprobada" : pendientes > 0 ? "pendiente" : rechazadas > 0 ? "rechazada" : estadoPrincipal;
  return { estado, interconsultaId: principal.interconsultaId, abiertos, pendientes, total: invitaciones.length };
}
