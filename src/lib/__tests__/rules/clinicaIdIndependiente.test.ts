/** Clínica con identificador independiente (el id NO es el uid de quien la fundó) junto a una clínica heredada
 * (id == uid). Mismas reglas, sin migrar nada: los permisos salen de la membresía vigente, no de la ruta. */

import { afterAll, afterEach, beforeAll, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const NUEVA = "k7Qm2Xp9Tn4Vb8Zc3Wd6"; // independiente
const HEREDADA = "uidFundadorHeredada"; // id == uid del fundador
const FUNDADORA = "uidFundadoraNueva";
const SOCIA = "uidSocia";
const AJENA = "uidOtraPersona";

beforeAll(async () => {
  testEnv = await crearEntornoDePrueba();
});
afterAll(async () => {
  await testEnv.cleanup();
});
afterEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
});

const dbDe = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const storageDe = (uid: string) => testEnv.authenticatedContext(uid).storage();
const paciente = (clinica: string, id = "p1") => `users/${clinica}/pacientes/${id}`;

/** Lo mismo que hace crearClinicaPropia: clínica → membresía propia de administrador → datos. */
async function crearClinicaNueva() {
  const db = dbDe(FUNDADORA);
  await assertSucceeds(setDoc(doc(db, "clinics", NUEVA), { ownerId: FUNDADORA, nombre: "", creadoEl: "2026-12-08" }));
  await assertSucceeds(
    setDoc(doc(db, `clinicMembers/${NUEVA}_${FUNDADORA}`), { clinicId: NUEVA, uid: FUNDADORA, role: "admin", status: "active", nombre: "", correo: "f@mo.test" })
  );
}

describe("clínica con identificador independiente", () => {
  it("la fundadora la crea y trabaja con ella sin que su uid aparezca en ninguna ruta", async () => {
    await crearClinicaNueva();
    const db = dbDe(FUNDADORA);
    await assertSucceeds(setDoc(doc(db, `users/${NUEVA}/procedimientos/limpieza`), { id: "limpieza" }));
    await assertSucceeds(setDoc(doc(db, paciente(NUEVA)), { id: "p1", name: "Paciente", creadoPorUid: FUNDADORA }));
    await assertSucceeds(setDoc(doc(db, `${paciente(NUEVA)}/pagos/pg1`), { total: 100 }));
    await assertSucceeds(uploadBytes(ref(storageDe(FUNDADORA), `${paciente(NUEVA)}/fotos/perfil/f.jpg`), new Uint8Array([1])));
  });

  it("nadie más entra por conocer el id; una persona ajena y otra clínica quedan aisladas", async () => {
    await crearClinicaNueva();
    await assertSucceeds(setDoc(doc(dbDe(FUNDADORA), paciente(NUEVA)), { id: "p1", name: "Paciente" }));
    await assertFails(getDoc(doc(dbDe(AJENA), paciente(NUEVA))));
    await assertFails(setDoc(doc(dbDe(AJENA), paciente(NUEVA, "pX")), { id: "pX" }));
    await assertFails(getDoc(doc(dbDe(AJENA), `clinics/${NUEVA}`)));
    // la clínica heredada de otra persona no se mezcla
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "clinics", HEREDADA), { ownerId: HEREDADA, nombre: "Heredada" });
      await setDoc(doc(ctx.firestore(), `clinicMembers/${HEREDADA}_${HEREDADA}`), { clinicId: HEREDADA, uid: HEREDADA, role: "admin", status: "active" });
      await setDoc(doc(ctx.firestore(), paciente(HEREDADA)), { id: "p1", name: "De la heredada" });
    });
    await assertFails(getDoc(doc(dbDe(FUNDADORA), paciente(HEREDADA))));
    await assertSucceeds(getDoc(doc(dbDe(HEREDADA), paciente(HEREDADA))));
  });

  it("no se puede crear una membresía de administrador en una clínica ajena ni con otro uid", async () => {
    await crearClinicaNueva();
    await assertFails(setDoc(doc(dbDe(AJENA), `clinicMembers/${NUEVA}_${AJENA}`), { clinicId: NUEVA, uid: AJENA, role: "admin", status: "active" }));
    await assertFails(setDoc(doc(dbDe(AJENA), `clinicMembers/${NUEVA}_${FUNDADORA}`), { clinicId: NUEVA, uid: FUNDADORA, role: "admin", status: "active" }));
  });

  it("cambiar de administrador conserva el mismo id, los mismos datos y la autoría; la fundadora, dada de baja, ya no entra", async () => {
    await crearClinicaNueva();
    await assertSucceeds(setDoc(doc(dbDe(FUNDADORA), paciente(NUEVA)), { id: "p1", name: "Paciente", creadoPorUid: FUNDADORA }));
    await assertSucceeds(setDoc(doc(dbDe(FUNDADORA), `${paciente(NUEVA)}/pagos/pg1`), { total: 100, creadoPorUid: FUNDADORA }));
    // la socia se une (invitación vigente) y la fundadora le entrega la administración
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `clinicMembers/${NUEVA}_${SOCIA}`), { clinicId: NUEVA, uid: SOCIA, role: "admin", status: "active" });
    });
    const dbFundadora = dbDe(FUNDADORA);
    const lote = writeBatch(dbFundadora);
    lote.update(doc(dbFundadora, `clinics/${NUEVA}`), { ownerId: SOCIA });
    await assertSucceeds(lote.commit());
    // el mismo id y los mismos datos, ahora con la socia al mando
    const lectura = await getDoc(doc(dbDe(SOCIA), paciente(NUEVA)));
    if (lectura.data()?.creadoPorUid !== FUNDADORA) throw new Error("se perdió la autoría histórica");
    await assertSucceeds(getDoc(doc(dbDe(SOCIA), `${paciente(NUEVA)}/pagos/pg1`)));
    // baja de la fundadora: revoca el acceso y no puede volver a darse de alta
    await assertSucceeds(updateDoc(doc(dbDe(SOCIA), `clinicMembers/${NUEVA}_${FUNDADORA}`), { status: "inactivo" }));
    await assertFails(getDoc(doc(dbDe(FUNDADORA), paciente(NUEVA))));
    await assertFails(getBytes(ref(storageDe(FUNDADORA), `${paciente(NUEVA)}/fotos/perfil/f.jpg`)));
    await assertFails(setDoc(doc(dbDe(FUNDADORA), `clinicMembers/${NUEVA}_${FUNDADORA}`), { clinicId: NUEVA, uid: FUNDADORA, role: "admin", status: "active" }));
  });

  it("la heredada y la independiente se comportan igual ante una baja", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "clinics", HEREDADA), { ownerId: SOCIA, nombre: "Heredada" });
      await setDoc(doc(db, `clinicMembers/${HEREDADA}_${SOCIA}`), { clinicId: HEREDADA, uid: SOCIA, role: "admin", status: "active" });
      await setDoc(doc(db, `clinicMembers/${HEREDADA}_${HEREDADA}`), { clinicId: HEREDADA, uid: HEREDADA, role: "admin", status: "inactivo" });
      await setDoc(doc(db, paciente(HEREDADA)), { id: "p1", name: "Paciente" });
    });
    await assertFails(getDoc(doc(dbDe(HEREDADA), paciente(HEREDADA)))); // fundador original, dado de baja
    await assertSucceeds(getDoc(doc(dbDe(SOCIA), paciente(HEREDADA))));
  });
});
