/** Avisos de solicitud de acceso a una interconsulta (la «campana»): llegan SOLO a la cuenta que debe decidir (por uid,
 * aunque haya otra cuenta con nombre idéntico), solo esa cuenta puede decidir, el solicitante recibe la respuesta y
 * reabrir el enlace nunca duplica nada. Caso ficticio, contra el emulador; nunca toca producción. */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
});

vi.mock("../../firebaseAdmin", async () => {
  const { getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-mo-local" });
  return { dbAdmin: getFirestore(app) };
});

import { dbAdmin } from "../../firebaseAdmin";
import {
  crearInvitacion,
  detalleSolicitudAcceso,
  estadoDeInvitacionParaCuenta,
  reclamarInvitacion,
  resolverSolicitudAcceso,
} from "../../conectaInvitaciones";
import { marcarNotificacionLeida } from "../../conectaNotificaciones";
import { idNotificacion, rutaNotificaciones, type NotificacionConecta } from "../../notificacionesConecta";
import type { SolicitudAcceso } from "../../invitacionesConecta";

// Cuentas ficticias. ALMA y ALMA_HOMONIMA se llaman igual en su perfil: solo el uid las distingue.
const ALMA = "uid-alma-robles";
const ALMA_HOMONIMA = "uid-alma-robles-homonima";
const COLEGA_DEL_CASO = "uid-colega-del-caso"; // participante, pero no es quien aprueba
const VERA = "uid-vera";
const PEDRO = "uid-pedro";
const CASO = "ic-aviso-1";
const CASO_VIEJO = "ic-aviso-viejo";
const GRUPO = "grupo-aviso-prueba-1";

const sinCuenta = async () => null;

async function avisos(uid: string): Promise<NotificacionConecta[]> {
  const snap = await dbAdmin.collection(rutaNotificaciones(uid)).get();
  return snap.docs.map((d) => d.data() as NotificacionConecta);
}
async function solicitudesDe(uid: string, caso = CASO): Promise<SolicitudAcceso[]> {
  const snap = await dbAdmin.collection("interconsultas").doc(caso).collection("solicitudesAcceso").where("solicitanteUid", "==", uid).get();
  return snap.docs.map((d) => d.data() as SolicitudAcceso);
}
async function participantes(caso = CASO): Promise<string[]> {
  return ((await dbAdmin.collection("interconsultas").doc(caso).get()).data()?.participantesAutorizados ?? []) as string[];
}

let token = "";

beforeAll(async () => {
  await dbAdmin.collection("interconsultas").doc(CASO).set({
    id: CASO,
    clinicaRemitenteId: "clinica-aviso",
    odontologoRemitenteUid: ALMA,
    // Datos clínicos presentes en el caso: ningún aviso debe arrastrarlos.
    resumenPaciente: { nombre: "Paciente Ficticia Uno", edadTexto: "30", condicionesSistemicas: ["Diabetes"] },
    participantesAutorizados: [ALMA, COLEGA_DEL_CASO],
    estado: "sent",
    historialEstados: [],
  });
  await dbAdmin.collection("perfilesProfesionalesPublicos").doc(ALMA).set({ nombreCompleto: "Alma Robles" });
  await dbAdmin.collection("perfilesProfesionalesPublicos").doc(ALMA_HOMONIMA).set({ nombreCompleto: "Alma Robles" });
  await dbAdmin.collection("perfilesProfesionalesPublicos").doc(VERA).set({ nombreCompleto: "Vera Prueba" });
  const inv = await crearInvitacion(ALMA, {
    interconsultaId: CASO,
    destinatarioNombre: "Mateo Valle",
    destinatarioCorreo: "mateo.valle@mail.com",
    canal: "whatsapp",
  });
  token = inv.tokenCrudo;
});

afterAll(async () => {
  await dbAdmin.recursiveDelete(dbAdmin.collection("interconsultas").doc(CASO));
  await dbAdmin.recursiveDelete(dbAdmin.collection("interconsultas").doc(CASO_VIEJO));
  for (const u of [ALMA, ALMA_HOMONIMA, COLEGA_DEL_CASO, VERA, PEDRO]) {
    await dbAdmin.recursiveDelete(dbAdmin.collection("users").doc(u));
    await dbAdmin.collection("perfilesProfesionalesPublicos").doc(u).delete();
    await dbAdmin.collection("rateLimitsConecta").doc(`invitacion_reclamar_${u}`).delete();
  }
  await dbAdmin.collection("rateLimitsConecta").doc(`invitacion_crear_${ALMA}`).delete();
  const inv = await dbAdmin.collection("invitacionesConecta").where("interconsultaId", "==", CASO).get();
  await Promise.all(inv.docs.map((d) => d.ref.delete()));
});

describe("llega el aviso a la cuenta que debe aprobar", () => {
  it("un correo que no coincide crea UNA solicitud y UN aviso, solo para Alma (por uid)", async () => {
    const r = await reclamarInvitacion(VERA, "vera@otra-cuenta.com", true, token);
    expect(r.tipo).toBe("solicitud_creada");

    const solicitudes = await solicitudesDe(VERA);
    expect(solicitudes).toHaveLength(1);
    expect(solicitudes[0]).toMatchObject({ estado: "pendiente", aprobadorUid: ALMA, identidadVerificadaUsada: "vera@otra-cuenta.com" });

    const deAlma = await avisos(ALMA);
    expect(deAlma).toHaveLength(1);
    expect(deAlma[0]).toMatchObject({
      id: idNotificacion("acceso_solicitado", solicitudes[0].id),
      tipo: "acceso_solicitado",
      interconsultaId: CASO,
      solicitudId: solicitudes[0].id,
      leida: false,
    });
    // Nadie más recibe nada: ni la homónima, ni el otro participante, ni la propia solicitante.
    expect(await avisos(ALMA_HOMONIMA)).toHaveLength(0);
    expect(await avisos(COLEGA_DEL_CASO)).toHaveLength(0);
    expect(await avisos(VERA)).toHaveLength(0);
  });

  it("el aviso es genérico: ningún dato del paciente ni del caso", async () => {
    const [aviso] = await avisos(ALMA);
    expect(Object.keys(aviso).sort()).toEqual(["creadoEl", "id", "interconsultaId", "leida", "solicitudId", "tipo"]);
    expect(JSON.stringify(aviso)).not.toMatch(/Paciente Ficticia|Diabetes/);
  });

  it("volver a abrir el enlace o repetir la solicitud no duplica la solicitud ni el aviso", async () => {
    const otra = await reclamarInvitacion(VERA, "vera@otra-cuenta.com", true, token);
    expect(otra.tipo).toBe("solicitud_creada");
    expect(await solicitudesDe(VERA)).toHaveLength(1);
    expect(await avisos(ALMA)).toHaveLength(1);
  });

  it("mientras está pendiente, la pantalla del enlace lo refleja y nada se otorga", async () => {
    expect(await estadoDeInvitacionParaCuenta(VERA, token)).toMatchObject({ estado: "pendiente", pendientes: 1, abiertos: 0 });
    expect(await participantes()).not.toContain(VERA);
    // El enlace sigue vivo (no se quema): un correo equivocado no gasta el único uso.
    expect(await estadoDeInvitacionParaCuenta(PEDRO, token)).toMatchObject({ estado: "ninguna" });
  });
});

describe("solo quien debe decidir puede decidir", () => {
  it("el detalle (nombre y correo verificado) lo ve Alma; Vera lo ve sin poder decidir; otras cuentas, nada", async () => {
    const [{ solicitudId }] = await avisos(ALMA);
    const paraAlma = await detalleSolicitudAcceso(ALMA, CASO, solicitudId, sinCuenta);
    expect(paraAlma).toMatchObject({
      estado: "pendiente",
      solicitanteNombre: "Vera Prueba",
      solicitanteCorreo: "vera@otra-cuenta.com",
      puedeDecidir: true,
    });
    expect(JSON.stringify(paraAlma)).not.toMatch(/Paciente Ficticia|Diabetes/);

    expect((await detalleSolicitudAcceso(VERA, CASO, solicitudId, sinCuenta)).puedeDecidir).toBe(false);
    for (const otro of [ALMA_HOMONIMA, COLEGA_DEL_CASO, PEDRO]) {
      await expect(detalleSolicitudAcceso(otro, CASO, solicitudId, sinCuenta)).rejects.toMatchObject({ status: 403 });
    }
  });

  it("ni la cuenta homónima de Alma, ni otro participante del caso, ni la solicitante pueden aprobar o rechazar", async () => {
    const [{ solicitudId }] = await avisos(ALMA);
    for (const intruso of [ALMA_HOMONIMA, COLEGA_DEL_CASO, VERA, PEDRO]) {
      await expect(resolverSolicitudAcceso(intruso, CASO, solicitudId, "aprobar")).rejects.toMatchObject({ status: 403 });
      await expect(resolverSolicitudAcceso(intruso, CASO, solicitudId, "rechazar")).rejects.toMatchObject({ status: 403 });
    }
    expect((await solicitudesDe(VERA))[0].estado).toBe("pendiente");
    expect(await participantes()).not.toContain(VERA);
  });

  it("abrir el aviso lo marca leído y la solicitud sigue pendiente; nadie marca avisos ajenos", async () => {
    const [aviso] = await avisos(ALMA);
    await expect(marcarNotificacionLeida(ALMA_HOMONIMA, aviso.id)).rejects.toMatchObject({ status: 404 });
    expect((await avisos(ALMA))[0].leida).toBe(false);

    await marcarNotificacionLeida(ALMA, aviso.id);
    expect((await avisos(ALMA))[0].leida).toBe(true);
    expect((await solicitudesDe(VERA))[0].estado).toBe("pendiente");
  });
});

describe("aprobar", () => {
  it("Alma aprueba: Vera queda en esta interconsulta, recibe «acceso aprobado» y la pantalla del enlace lo refleja", async () => {
    const [{ solicitudId }] = await avisos(ALMA);
    await resolverSolicitudAcceso(ALMA, CASO, solicitudId, "aprobar");

    expect((await solicitudesDe(VERA))[0]).toMatchObject({ estado: "aprobada", resueltoPorUid: ALMA });
    expect(await participantes()).toEqual([ALMA, COLEGA_DEL_CASO, VERA]);

    const deVera = await avisos(VERA);
    expect(deVera).toHaveLength(1);
    expect(deVera[0]).toMatchObject({ tipo: "acceso_aprobado", interconsultaId: CASO, solicitudId, leida: false });

    expect(await estadoDeInvitacionParaCuenta(VERA, token)).toMatchObject({ estado: "aprobada", abiertos: 1, interconsultaId: CASO });
    // Volver a abrir el enlace no crea otra solicitud: ya es parte del caso.
    expect((await reclamarInvitacion(VERA, "vera@otra-cuenta.com", true, token)).tipo).toBe("acceso_otorgado");
    expect(await solicitudesDe(VERA)).toHaveLength(1);
    expect(await avisos(ALMA)).toHaveLength(1);
  });

  it("queda en la bitácora del caso y no se puede decidir dos veces", async () => {
    const [{ solicitudId }] = await avisos(ALMA);
    await expect(resolverSolicitudAcceso(ALMA, CASO, solicitudId, "aprobar")).rejects.toMatchObject({ status: 409 });
    await expect(resolverSolicitudAcceso(ALMA, CASO, solicitudId, "rechazar")).rejects.toMatchObject({ status: 409 });

    const eventos = await dbAdmin.collection("interconsultas").doc(CASO).collection("eventos").get();
    const tipos = eventos.docs.map((d) => d.data().tipo);
    expect(tipos).toContain("solicitud_acceso_creada");
    expect(tipos).toContain("solicitud_acceso_aprobada");
    expect(await avisos(VERA)).toHaveLength(1);
  });

  it("el aviso de Alma queda leído, y con el detalle ya no pide decidir", async () => {
    const [aviso] = await avisos(ALMA);
    expect(aviso.leida).toBe(true);
    const d = await detalleSolicitudAcceso(ALMA, CASO, aviso.solicitudId, sinCuenta);
    expect(d).toMatchObject({ estado: "aprobada", puedeDecidir: false });
  });
});

describe("rechazar", () => {
  it("Alma rechaza a Pedro: no obtiene acceso, recibe el aviso de rechazo y reabrir el enlace no vuelve a pedir", async () => {
    await reclamarInvitacion(PEDRO, "pedro@otra-cuenta.com", true, token);
    const [solicitud] = await solicitudesDe(PEDRO);
    expect(solicitud.estado).toBe("pendiente");
    expect((await avisos(ALMA)).filter((a) => a.solicitudId === solicitud.id)).toHaveLength(1);
    // Con 2 solicitudes de personas distintas, cada una tiene su propio aviso (uno por cuenta y caso).
    expect(await avisos(ALMA)).toHaveLength(2);

    await resolverSolicitudAcceso(ALMA, CASO, solicitud.id, "rechazar");
    expect((await solicitudesDe(PEDRO))[0]).toMatchObject({ estado: "rechazada", resueltoPorUid: ALMA });
    expect(await participantes()).not.toContain(PEDRO);
    expect((await avisos(PEDRO))[0]).toMatchObject({ tipo: "acceso_rechazado", interconsultaId: CASO });

    expect((await reclamarInvitacion(PEDRO, "pedro@otra-cuenta.com", true, token)).tipo).toBe("solicitud_rechazada");
    expect(await solicitudesDe(PEDRO)).toHaveLength(1);
    expect(await avisos(ALMA)).toHaveLength(2);
    expect(await estadoDeInvitacionParaCuenta(PEDRO, token)).toMatchObject({ estado: "rechazada" });
  });
});

describe("solicitudes anteriores a este cambio (sin aprobadorUid)", () => {
  it("decide quien envió el caso, y un participante cualquiera sigue sin poder", async () => {
    await dbAdmin.collection("interconsultas").doc(CASO_VIEJO).set({
      id: CASO_VIEJO,
      clinicaRemitenteId: "clinica-aviso",
      odontologoRemitenteUid: ALMA,
      participantesAutorizados: [ALMA, COLEGA_DEL_CASO],
      estado: "sent",
      historialEstados: [],
    });
    await dbAdmin.collection("interconsultas").doc(CASO_VIEJO).collection("solicitudesAcceso").doc("sol-vieja").set({
      id: "sol-vieja",
      solicitanteUid: VERA,
      identidadVerificadaUsada: "vera@otra-cuenta.com",
      estado: "pendiente",
      creadoEl: new Date().toISOString(),
      venceEl: new Date(Date.now() + 86_400_000).toISOString(),
    });
    await expect(resolverSolicitudAcceso(COLEGA_DEL_CASO, CASO_VIEJO, "sol-vieja", "aprobar")).rejects.toMatchObject({ status: 403 });
    await resolverSolicitudAcceso(ALMA, CASO_VIEJO, "sol-vieja", "aprobar");
    expect(await participantes(CASO_VIEJO)).toContain(VERA);
    // Su aviso de decisión no existía (la solicitud es anterior): resolver no inventa uno para Alma.
    expect((await avisos(ALMA)).some((a) => a.solicitudId === "sol-vieja")).toBe(false);
  });
});

describe("el mismo envío de varios casos", () => {
  it("cada caso pide su propia aprobación y su propio aviso; el estado del enlace suma los casos", async () => {
    const IDS = ["ic-aviso-g1", "ic-aviso-g2"];
    const MARIO = "uid-mario-grupo";
    try {
      for (const id of IDS) {
        await dbAdmin.collection("interconsultas").doc(id).set({
          id,
          clinicaRemitenteId: "clinica-aviso",
          odontologoRemitenteUid: ALMA,
          participantesAutorizados: [ALMA],
          estado: "sent",
          historialEstados: [],
        });
      }
      const a = await crearInvitacion(ALMA, { interconsultaId: IDS[0], canal: "whatsapp", grupoId: GRUPO });
      await crearInvitacion(ALMA, { interconsultaId: IDS[1], canal: "whatsapp", grupoId: GRUPO });

      const r = await reclamarInvitacion(MARIO, "mario@mail.com", true, a.tokenCrudo);
      expect(r).toMatchObject({ tipo: "solicitud_creada", adicionales: 1 });
      const nuevos = (await avisos(ALMA)).filter((n) => IDS.includes(n.interconsultaId));
      expect(nuevos.map((n) => n.interconsultaId).sort()).toEqual(IDS);

      // Aprueba solo el primero: solo ese caso se abre.
      const primero = nuevos.find((n) => n.interconsultaId === IDS[0])!;
      await resolverSolicitudAcceso(ALMA, IDS[0], primero.solicitudId, "aprobar");
      expect(await participantes(IDS[0])).toContain(MARIO);
      expect(await participantes(IDS[1])).not.toContain(MARIO);
      expect(await estadoDeInvitacionParaCuenta(MARIO, a.tokenCrudo)).toMatchObject({ estado: "aprobada", abiertos: 1, pendientes: 1, total: 2 });
    } finally {
      for (const id of IDS) await dbAdmin.recursiveDelete(dbAdmin.collection("interconsultas").doc(id));
      await dbAdmin.recursiveDelete(dbAdmin.collection("users").doc(MARIO));
      await dbAdmin.collection("rateLimitsConecta").doc(`invitacion_reclamar_${MARIO}`).delete();
      const inv = await dbAdmin.collection("invitacionesConecta").where("grupoId", "==", GRUPO).get();
      await Promise.all(inv.docs.map((d) => d.ref.delete()));
    }
  });
});
