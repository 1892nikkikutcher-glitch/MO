/** Código general de la clínica: identifica la clínica e inicia una SOLICITUD; nunca da acceso, y desde el cliente
 * nadie puede ponerse una membresía pendiente (ni activa) por su cuenta. Corren contra el emulador. */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;
const CLINICA = "clinicaUno";
const OTRA = "clinicaDos";
const ADMIN = "uidAdmin";
const ADMIN_OTRA = "uidAdminOtra";
const COLAB = "uidColab";
const EXTRANO = "uidExtrano";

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
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: ADMIN, nombre: "Uno" });
    await setDoc(doc(db, "clinics", OTRA), { ownerId: ADMIN_OTRA, nombre: "Dos" });
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${ADMIN}`), { clinicId: CLINICA, uid: ADMIN, role: "admin", status: "active" });
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), { clinicId: CLINICA, uid: COLAB, role: "colaborador", status: "active" });
    await setDoc(doc(db, `clinicMembers/${OTRA}_${ADMIN_OTRA}`), { clinicId: OTRA, uid: ADMIN_OTRA, role: "admin", status: "active" });
    await setDoc(doc(db, "clinicCodigos/ABCDEFGH"), { clinicId: CLINICA, activo: true });
  });
});

describe("el código de la clínica", () => {
  it("un administrador crea, ve y desactiva el código de su clínica", async () => {
    const db = testEnv.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(setDoc(doc(db, "clinicCodigos/KLMNPQRS"), { clinicId: CLINICA, activo: true }));
    await assertSucceeds(getDoc(doc(db, "clinicCodigos/ABCDEFGH")));
    await assertSucceeds(updateDoc(doc(db, "clinicCodigos/ABCDEFGH"), { activo: false }));
    await assertSucceeds(deleteDoc(doc(db, "clinicCodigos/KLMNPQRS")));
  });

  it("un colaborador no ve ni crea códigos", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertFails(getDoc(doc(db, "clinicCodigos/ABCDEFGH")));
    await assertFails(setDoc(doc(db, "clinicCodigos/KLMNPQRS"), { clinicId: CLINICA, activo: true }));
  });

  it("el administrador de otra clínica no ve, pisa ni desactiva el código ajeno", async () => {
    const db = testEnv.authenticatedContext(ADMIN_OTRA).firestore();
    await assertFails(getDoc(doc(db, "clinicCodigos/ABCDEFGH")));
    // intentar "crear" un código que ya existe equivale a pisarlo
    await assertFails(setDoc(doc(db, "clinicCodigos/ABCDEFGH"), { clinicId: OTRA, activo: true }));
    await assertFails(updateDoc(doc(db, "clinicCodigos/ABCDEFGH"), { activo: false }));
    await assertFails(deleteDoc(doc(db, "clinicCodigos/ABCDEFGH")));
  });

  it("no se puede crear un código a nombre de otra clínica", async () => {
    const db = testEnv.authenticatedContext(ADMIN).firestore();
    await assertFails(setDoc(doc(db, "clinicCodigos/KLMNPQRS"), { clinicId: OTRA, activo: true }));
  });

  it("alguien sin sesión de la clínica no lo lee", async () => {
    const db = testEnv.authenticatedContext(EXTRANO).firestore();
    await assertFails(getDoc(doc(db, "clinicCodigos/ABCDEFGH")));
    await assertFails(setDoc(doc(db, "clinicCodigos/ZZZZZZZZ"), { clinicId: CLINICA, activo: true }));
  });
});

describe("solicitar unirse desde el cliente", () => {
  it("nadie puede ponerse una membresía pendiente ni activa con solo conocer el código", async () => {
    const db = testEnv.authenticatedContext(EXTRANO, { email: "extrano@ejemplo.com" }).firestore();
    for (const status of ["pendiente", "active"]) {
      await assertFails(
        setDoc(doc(db, `clinicMembers/${CLINICA}_${EXTRANO}`), { clinicId: CLINICA, uid: EXTRANO, role: "colaborador", status })
      );
    }
  });

  it("una persona pendiente se ve a sí misma pero no entra a los datos de la clínica", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `clinicMembers/${CLINICA}_${EXTRANO}`), { clinicId: CLINICA, uid: EXTRANO, role: "colaborador", status: "pendiente" });
      await setDoc(doc(db, `users/${CLINICA}/pacientes/p1`), { name: "Paciente" });
    });
    const db = testEnv.authenticatedContext(EXTRANO).firestore();
    await assertSucceeds(getDoc(doc(db, `clinicMembers/${CLINICA}_${EXTRANO}`)));
    await assertFails(getDoc(doc(db, `users/${CLINICA}/pacientes/p1`)));
    // y no puede aprobarse a sí misma
    await assertFails(updateDoc(doc(db, `clinicMembers/${CLINICA}_${EXTRANO}`), { status: "active" }));
  });

  it("el administrador aprueba la solicitud y la persona entra con el rol elegido", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `clinicMembers/${CLINICA}_${EXTRANO}`), { clinicId: CLINICA, uid: EXTRANO, role: "colaborador", status: "pendiente" });
      await setDoc(doc(db, `users/${CLINICA}/pacientes/p1`), { name: "Paciente" });
    });
    const admin = testEnv.authenticatedContext(ADMIN).firestore();
    await assertSucceeds(updateDoc(doc(admin, `clinicMembers/${CLINICA}_${EXTRANO}`), { status: "active", role: "odontologo" }));
    const persona = testEnv.authenticatedContext(EXTRANO).firestore();
    await assertSucceeds(getDoc(doc(persona, `users/${CLINICA}/pacientes/p1`)));
  });

  it("el administrador de otra clínica no puede aprobar solicitudes de esta", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `clinicMembers/${CLINICA}_${EXTRANO}`), { clinicId: CLINICA, uid: EXTRANO, role: "colaborador", status: "pendiente" });
    });
    const otro = testEnv.authenticatedContext(ADMIN_OTRA).firestore();
    await assertFails(updateDoc(doc(otro, `clinicMembers/${CLINICA}_${EXTRANO}`), { status: "active" }));
  });
});
