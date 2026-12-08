/** La clínica siempre conserva un administrador activo, y la baja del titular original revoca su acceso de verdad.
 * Corren contra el emulador, nunca contra producción. */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const CLINICA = "clinicaTitular"; // clínica heredada: id == uid del titular
const TITULAR = CLINICA;
const SOCIO = "uidSocioAdmin";
const RECEPCION = "uidRecepcion";

beforeAll(async () => {
  testEnv = await crearEntornoDePrueba();
});
afterAll(async () => {
  await testEnv.cleanup();
});
afterEach(async () => {
  await testEnv.clearFirestore();
});

const miembro = (uid: string) => `clinicMembers/${CLINICA}_${uid}`;
const paciente = `users/${CLINICA}/pacientes/p1`;

beforeEach(async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: TITULAR, nombre: "Clínica" });
    for (const [uid, role] of [[TITULAR, "admin"], [SOCIO, "admin"], [RECEPCION, "colaborador"]] as const) {
      await setDoc(doc(db, miembro(uid)), { clinicId: CLINICA, uid, role, status: "active", nombre: uid });
    }
    await setDoc(doc(db, paciente), { id: "p1", name: "Paciente", creadoPorUid: TITULAR });
  });
});

const dbDe = (uid: string) => testEnv.authenticatedContext(uid).firestore();

describe("Siempre hay un administrador activo", () => {
  it("otro administrador no puede quitar, desactivar ni bajar de rol al dueño registrado", async () => {
    const db = dbDe(SOCIO);
    await assertFails(deleteDoc(doc(db, miembro(TITULAR))));
    await assertFails(updateDoc(doc(db, miembro(TITULAR)), { status: "inactivo" }));
    await assertFails(updateDoc(doc(db, miembro(TITULAR)), { role: "colaborador" }));
  });

  it("el dueño registrado no se desactiva ni se baja de rol a sí mismo", async () => {
    const db = dbDe(TITULAR);
    await assertFails(updateDoc(doc(db, miembro(TITULAR)), { status: "inactivo" }));
    await assertFails(updateDoc(doc(db, miembro(TITULAR)), { role: "odontologo" }));
    await assertFails(deleteDoc(doc(db, miembro(TITULAR))));
  });

  it("sí se pueden editar los datos de contacto del dueño, y desactivar o bajar a cualquier otra persona", async () => {
    await assertSucceeds(updateDoc(doc(dbDe(SOCIO), miembro(TITULAR)), { whatsapp: "5555550000" }));
    await assertSucceeds(updateDoc(doc(dbDe(TITULAR), miembro(RECEPCION)), { status: "inactivo" }));
    await assertSucceeds(updateDoc(doc(dbDe(TITULAR), miembro(SOCIO)), { role: "colaborador" }));
  });

  it("para relevar al titular primero se transfiere la administración; después se le da de baja y pierde el acceso", async () => {
    await assertSucceeds(updateDoc(doc(dbDe(TITULAR), `clinics/${CLINICA}`), { ownerId: SOCIO }));
    // ya no es el dueño registrado: el nuevo administrador puede darlo de baja
    await assertSucceeds(updateDoc(doc(dbDe(SOCIO), miembro(TITULAR)), { status: "inactivo" }));
    // la baja revoca el acceso, aunque el titular original sea quien fundó la clínica (su uid == id de la clínica)
    await assertFails(getDoc(doc(dbDe(TITULAR), paciente)));
    await assertFails(setDoc(doc(dbDe(TITULAR), `users/${CLINICA}/pacientes/pNuevo`), { id: "pNuevo" }));
    // y no puede reactivarse ni volver a crear su membresía por su cuenta
    await assertFails(updateDoc(doc(dbDe(TITULAR), miembro(TITULAR)), { status: "active" }));
    await assertFails(setDoc(doc(dbDe(TITULAR), miembro(TITULAR)), { clinicId: CLINICA, uid: TITULAR, role: "admin", status: "active" }));
    // lo que firmó sigue ahí, con su autoría
    const lectura = await getDoc(doc(dbDe(SOCIO), paciente));
    if (lectura.data()?.creadoPorUid !== TITULAR) throw new Error("se perdió la autoría histórica");
  });

  it("no se puede transferir a alguien que no es administrador activo", async () => {
    await assertFails(updateDoc(doc(dbDe(TITULAR), `clinics/${CLINICA}`), { ownerId: RECEPCION }));
  });
});
