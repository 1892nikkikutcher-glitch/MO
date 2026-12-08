/** /api/clinicas/solicitar-union contra el emulador: el código inicia una solicitud PENDIENTE (nunca acceso), deja
 * constancia en la bitácora y no se puede usar con un código apagado o inventado. Nunca toca producción. */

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
import { POST } from "../../../app/api/clinicas/solicitar-union/route";

const CLINICA = `clinica-union-${Date.now()}`;
const CODIGO = "ABCDEFGH";
const CODIGO_APAGADO = "JKMNPQRS";

function pedir(cuerpo: unknown) {
  return POST(new NextRequest("http://localhost/api/clinicas/solicitar-union", { method: "POST", body: JSON.stringify(cuerpo) }));
}
const como = (uid: string, email: string | null = `${uid}@ejemplo.com`) => {
  sesion.actual = { uid, email, emailVerificado: true };
};

beforeAll(async () => {
  await dbAdmin.collection("clinics").doc(CLINICA).set({ ownerId: "dueno", nombre: "Sonríe X Todos Dental" });
  // un código vigente (el id del documento ES el código) y uno apagado
  await dbAdmin.collection("clinicCodigos").doc(CODIGO).set({ clinicId: CLINICA, activo: true });
  await dbAdmin.collection("clinicCodigos").doc(CODIGO_APAGADO).set({ clinicId: CLINICA, activo: false });
});

describe("solicitar unirse a una clínica", () => {
  it("crea una solicitud pendiente con el rol más bajo y la anota en la bitácora", async () => {
    const uid = `nuevo-${Date.now()}`;
    como(uid);
    const res = await pedir({ codigo: "abcd-efgh", nombre: "Dra. Ana" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, estado: "pendiente", nombreClinica: "Sonríe X Todos Dental" });

    const miembro = (await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).get()).data();
    expect(miembro).toMatchObject({ clinicId: CLINICA, uid, role: "colaborador", status: "pendiente", nombre: "Dra. Ana" });

    const bitacora = await dbAdmin.collection("clinicAccessLog").where("clinicId", "==", CLINICA).where("objetivoUid", "==", uid).get();
    expect(bitacora.size).toBe(1);
    expect(bitacora.docs[0].data()).toMatchObject({ accion: "solicito_union", actorUid: uid });
  });

  it("no duplica una solicitud ya enviada", async () => {
    const uid = `repetido-${Date.now()}`;
    como(uid);
    await pedir({ codigo: CODIGO });
    const segunda = await pedir({ codigo: CODIGO });
    expect(await segunda.json()).toMatchObject({ estado: "ya_pendiente" });
    const bitacora = await dbAdmin.collection("clinicAccessLog").where("objetivoUid", "==", uid).get();
    expect(bitacora.size).toBe(1);
  });

  it("no toca a quien ya es integrante activo", async () => {
    const uid = `activo-${Date.now()}`;
    await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).set({ clinicId: CLINICA, uid, role: "admin", status: "active" });
    como(uid);
    const res = await pedir({ codigo: CODIGO });
    expect(await res.json()).toMatchObject({ estado: "ya_activo" });
    const miembro = (await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).get()).data();
    expect(miembro).toMatchObject({ role: "admin", status: "active" });
  });

  it("quien estaba desactivado vuelve a pendiente: el código no lo reactiva", async () => {
    const uid = `desactivado-${Date.now()}`;
    await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).set({ clinicId: CLINICA, uid, role: "odontologo", status: "inactivo" });
    como(uid);
    const res = await pedir({ codigo: CODIGO });
    expect(await res.json()).toMatchObject({ estado: "pendiente" });
    const miembro = (await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).get()).data();
    expect(miembro).toMatchObject({ status: "pendiente", role: "colaborador" });
  });

  it("rechaza un código apagado, inventado o mal escrito con el mismo mensaje", async () => {
    como(`curioso-${Date.now()}`);
    for (const codigo of [CODIGO_APAGADO, "ZZZZ2222", "ab", "0000-0000"]) {
      const res = await pedir({ codigo });
      expect(res.status).toBe(404);
      expect((await res.json()).error).toMatch(/no es válido/);
    }
  });

  it("no crea ninguna membresía cuando el código falla", async () => {
    const uid = `sin-efecto-${Date.now()}`;
    como(uid);
    await pedir({ codigo: "ZZZZ2222" });
    const miembro = await dbAdmin.collection("clinicMembers").doc(`${CLINICA}_${uid}`).get();
    expect(miembro.exists).toBe(false);
  });
});
