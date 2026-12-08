/** Las operaciones de la CUENTA del titular (año gratis, referidos, contacto) encuentran su clínica sin suponer que
 * su id sea su uid. Contra el emulador, con datos ficticios. */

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

import { dbAdmin } from "../../firebaseAdmin";
import { clinicaDelTitular } from "../../clinicaTitularServer";
import { confirmarReferido, miReferido, reclamarAnioGratis } from "../../anioGratisServer";

const SUFIJO = Date.now();
const HEREDADO = `titular-heredado-${SUFIJO}`;
const INDEPENDIENTE = `titular-nuevo-${SUFIJO}`;
const ID_CLINICA = `clinicaIndependiente${SUFIJO}`;
const SIN_CLINICA = `sin-clinica-${SUFIJO}`;

beforeAll(async () => {
  await dbAdmin.collection("clinics").doc(HEREDADO).set({ ownerId: HEREDADO, nombre: "Heredada", creadoEl: "2026-01-01" });
  await dbAdmin.collection("clinics").doc(ID_CLINICA).set({ ownerId: INDEPENDIENTE, nombre: "Independiente", creadoEl: "2026-12-01" });
});

describe("clínica del titular", () => {
  it("la heredada se resuelve por su uid y la independiente por su titular", async () => {
    expect((await clinicaDelTitular(HEREDADO))?.id).toBe(HEREDADO);
    expect((await clinicaDelTitular(INDEPENDIENTE))?.id).toBe(ID_CLINICA);
    expect(await clinicaDelTitular(SIN_CLINICA)).toBeNull();
  });

  it("si es titular de dos, toma la más antigua (la de su cuenta)", async () => {
    await dbAdmin.collection("clinics").doc(`${ID_CLINICA}Segunda`).set({ ownerId: INDEPENDIENTE, nombre: "Segunda", creadoEl: "2026-12-05" });
    expect((await clinicaDelTitular(INDEPENDIENTE))?.id).toBe(ID_CLINICA);
  });

  it("el año gratis y el código de referido se guardan en la clínica independiente, no en una con el uid", async () => {
    const res = await reclamarAnioGratis(INDEPENDIENTE);
    expect(["otorgado", "cerrada", "agotado"]).toContain(res.estado);
    const codigo = await miReferido(INDEPENDIENTE);
    expect(codigo?.codigo).toBeTruthy();
    expect((await dbAdmin.collection("clinics").doc(ID_CLINICA).get()).data()?.codigoReferido).toBe(codigo?.codigo);
    expect((await dbAdmin.collection("clinics").doc(INDEPENDIENTE).get()).exists).toBe(false);
  });

  it("sin clínica no inventa nada", async () => {
    expect(await reclamarAnioGratis(SIN_CLINICA)).toEqual({ estado: "sin-clinica" });
    expect(await miReferido(SIN_CLINICA)).toBeNull();
    expect(await confirmarReferido(SIN_CLINICA)).toEqual({ estado: "sin-clinica" });
  });
});
