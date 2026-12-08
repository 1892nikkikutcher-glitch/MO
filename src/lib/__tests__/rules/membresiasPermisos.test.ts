/** Huecos de permisos sobre la propia membresía y sobre `clinics/{id}.ownerId`. Corren contra el emulador, nunca
 * contra producción:
 *   firebase emulators:exec --only auth,firestore,storage "npm run test:emulator" */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const CLINICA = "clinicaDueno";
const OTRA = "otraClinica";
const ADMIN = "uidAdmin";
const COLAB = "uidColaboradorLimitado";
const INVITADO = "uidInvitado";
const CORREO_INVITADO = "invitado@ejemplo.com";

beforeAll(async () => {
  testEnv = await crearEntornoDePrueba();
});
afterAll(async () => {
  await testEnv.cleanup();
});
afterEach(async () => {
  await testEnv.clearFirestore();
});

beforeEach(async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: CLINICA, nombre: "Clínica" });
    await setDoc(doc(db, "clinics", OTRA), { ownerId: "otroDueno", nombre: "Otra" });
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${ADMIN}`), { clinicId: CLINICA, uid: ADMIN, role: "admin", status: "active" });
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), {
      clinicId: CLINICA, uid: COLAB, nombre: "Colab", role: "colaborador", status: "active", recursosVisibles: ["r1"],
    });
    await setDoc(doc(db, `users/${CLINICA}/citas/c1`), { medicoId: "r2", fecha: "2026-12-10" });
  });
});

describe("la propia membresía", () => {
  it("un colaborador limitado NO puede quitarse su límite de calendarios", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertFails(getDoc(doc(db, `users/${CLINICA}/citas/c1`)));
    await assertFails(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { recursosVisibles: [] }));
    await assertFails(getDoc(doc(db, `users/${CLINICA}/citas/c1`)));
  });

  it("no puede cambiarse el rol ni el estado", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertFails(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { role: "admin" }));
    await assertFails(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { status: "inactive" }));
  });

  it("sí puede actualizar sus datos de contacto", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertSucceeds(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { nombre: "Nuevo nombre", whatsapp: "5512345678" }));
  });

  it("un administrador sí puede cambiarle el límite y el rol a un integrante", async () => {
    const db = testEnv.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { recursosVisibles: [] }));
    await assertSucceeds(updateDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { role: "odontologo" }));
  });
});

describe("reclamar una invitación", () => {
  async function sembrarInvitacion() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `clinicInvites/${CLINICA}_${CORREO_INVITADO}`), {
        clinicId: CLINICA, nombreClinica: "Clínica", email: CORREO_INVITADO, nombre: "Invitado", role: "colaborador", status: "pending",
      });
    });
  }
  const sesionInvitado = () => testEnv.authenticatedContext(INVITADO, { email: CORREO_INVITADO }).firestore();

  it("con una invitación vigente puede crear su membresía bien formada", async () => {
    await sembrarInvitacion();
    await assertSucceeds(
      setDoc(doc(sesionInvitado(), `clinicMembers/${CLINICA}_${INVITADO}`), {
        clinicId: CLINICA, uid: INVITADO, nombre: "Invitado", correo: CORREO_INVITADO, role: "colaborador", status: "active",
      })
    );
  });

  it("no puede apuntar el documento a otra clínica con el campo clinicId", async () => {
    await sembrarInvitacion();
    await assertFails(
      setDoc(doc(sesionInvitado(), `clinicMembers/${CLINICA}_${INVITADO}`), {
        clinicId: OTRA, uid: INVITADO, role: "colaborador", status: "active",
      })
    );
  });

  it("no puede traer su propio límite de calendarios", async () => {
    await sembrarInvitacion();
    await assertFails(
      setDoc(doc(sesionInvitado(), `clinicMembers/${CLINICA}_${INVITADO}`), {
        clinicId: CLINICA, uid: INVITADO, role: "colaborador", status: "active", recursosVisibles: [],
      })
    );
  });
});

describe("el dueño registrado de la clínica", () => {
  it("un administrador NO puede ponerse a sí mismo como dueño", async () => {
    const db = testEnv.authenticatedContext(ADMIN).firestore();
    await assertFails(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: ADMIN }));
  });

  it("un administrador sí puede editar los demás datos de la clínica", async () => {
    const db = testEnv.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(updateDoc(doc(db, `clinics/${CLINICA}`), { nombre: "Clínica renombrada" }));
  });
});
