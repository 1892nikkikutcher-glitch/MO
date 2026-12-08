/** La bandeja de avisos de MO Conecta vive en una ruta PERSONAL: solo su dueño la lee (ni el equipo de su clínica ni
 * otra cuenta), aunque el servidor es quien la llena. Sin regla nueva: ya la cubre el candado de rutas personales. */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { crearEntornoDePrueba } from "./setup";
import { idNotificacion, rutaNotificaciones } from "../../notificacionesConecta";

let testEnv: RulesTestEnvironment;
const DUENO = "uidDuenoAvisos";
const COLEGA = "uidColegaAvisos"; // miembro activo de la clínica del dueño
const AJENO = "uidAjenoAvisos";
const ID = idNotificacion("acceso_solicitado", "sol123");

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
    await setDoc(doc(db, "clinics", DUENO), { ownerId: DUENO, nombre: "Clínica" });
    await setDoc(doc(db, `clinicMembers/${DUENO}_${COLEGA}`), { clinicId: DUENO, uid: COLEGA, role: "colaborador", status: "active" });
    await setDoc(doc(db, `${rutaNotificaciones(DUENO)}/${ID}`), {
      id: ID,
      tipo: "acceso_solicitado",
      interconsultaId: "ic1",
      solicitudId: "sol123",
      creadoEl: new Date().toISOString(),
      leida: false,
    });
  });
});

describe("avisos de MO Conecta", () => {
  it("el dueño lee su bandeja", async () => {
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertSucceeds(getDoc(doc(db, `${rutaNotificaciones(DUENO)}/${ID}`)));
    await assertSucceeds(getDocs(collection(db, rutaNotificaciones(DUENO))));
  });

  it("ni un colega de su clínica ni otra cuenta la leen", async () => {
    for (const uid of [COLEGA, AJENO]) {
      const db = testEnv.authenticatedContext(uid).firestore();
      await assertFails(getDoc(doc(db, `${rutaNotificaciones(DUENO)}/${ID}`)));
      await assertFails(getDocs(collection(db, rutaNotificaciones(DUENO))));
    }
  });

  it("nadie sin sesión la lee", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(db, rutaNotificaciones(DUENO))));
  });

  it("nadie escribe en la bandeja de otra persona", async () => {
    for (const uid of [COLEGA, AJENO]) {
      const db = testEnv.authenticatedContext(uid).firestore();
      await assertFails(setDoc(doc(db, `${rutaNotificaciones(DUENO)}/falso`), { tipo: "acceso_aprobado" }));
    }
  });
});
