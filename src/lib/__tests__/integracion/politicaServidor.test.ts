/** Las rutas del servidor (recibos, facturación) aplican la MISMA política que las reglas de Firestore: el
 * administrador activo; para cobrar y compartir recibos, también quien tiene `permisoCobros`; una baja, un
 * especialista externo o alguien de otra clínica quedan fuera. Contra el emulador, con cuentas ficticias. */

import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
});

vi.mock("../../firebaseAdmin", async () => {
  const { getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-mo-local" });
  return { dbAdmin: getFirestore(app), authAdmin: {} };
});

const sesion = vi.hoisted(() => ({ actual: { uid: "", email: "" as string | null, emailVerificado: true } }));
vi.mock("../../adminAuth", () => ({ verificarSesion: async () => sesion.actual }));

import { NextRequest } from "next/server";
import { dbAdmin } from "../../firebaseAdmin";
import { POST as crearRecibo } from "../../../app/api/recibos/route";
import { GET as descargarFactura } from "../../../app/api/facturacion/descargar/route";

const CLINICA = `clinica-politica-${Date.now()}`;
const OTRA = `${CLINICA}-otra`;

const como = (uid: string) => {
  sesion.actual = { uid, email: `${uid}@ejemplo.com`, emailVerificado: true };
};
const reciboDe = (clinicaId: string) => ({
  clinicaId,
  pacienteNombre: "Paciente Ficticio",
  clinicaNombre: "Clínica de prueba",
  pago: { id: "pg1", fecha: "2026-12-08", medico: "Dra. Prueba", formaPago: "Efectivo", total: 500, lineas: [] },
});
const pedirRecibo = (clinicaId: string) =>
  crearRecibo(new NextRequest("http://localhost/api/recibos", { method: "POST", body: JSON.stringify(reciboDe(clinicaId)) }));
const pedirFactura = (clinicaId: string) =>
  descargarFactura(new NextRequest(`http://localhost/api/facturacion/descargar?clinicaId=${clinicaId}&facturaId=f1&formato=pdf`));

async function miembro(uid: string, datos: Record<string, unknown>, clinicaId = CLINICA) {
  await dbAdmin.collection("clinicMembers").doc(`${clinicaId}_${uid}`).set({ clinicId: clinicaId, uid, status: "active", ...datos });
}

beforeAll(async () => {
  await miembro("admin", { role: "admin" });
  await miembro("recepcion", { role: "colaborador" });
  await miembro("recepcionCobros", { role: "colaborador", permisoCobros: true });
  await miembro("especialistaCobros", { role: "especialista", permisoCobros: true });
  await miembro("exAdmin", { role: "admin", status: "inactivo" });
  await miembro("adminDeOtra", { role: "admin" }, OTRA);
});

describe("recibos: quién puede compartirlos", () => {
  it.each([["admin"], ["recepcionCobros"]])("%s sí", async (uid) => {
    como(uid);
    expect((await pedirRecibo(CLINICA)).status).toBe(200);
  });

  it.each([["recepcion"], ["especialistaCobros"], ["exAdmin"], ["adminDeOtra"], ["desconocido"]])("%s no", async (uid) => {
    como(uid);
    expect((await pedirRecibo(CLINICA)).status).toBe(403);
  });
});

describe("facturación: solo el administrador activo de esa clínica", () => {
  it("el administrador pasa la autorización (sin PAC configurado responde 503, no 403)", async () => {
    como("admin");
    expect((await pedirFactura(CLINICA)).status).not.toBe(403);
  });

  it.each([["recepcion"], ["recepcionCobros"], ["especialistaCobros"], ["exAdmin"], ["adminDeOtra"]])("%s no", async (uid) => {
    como(uid);
    expect((await pedirFactura(CLINICA)).status).toBe(403);
  });
});
