/** Cambio de administrador: la clínica conserva su identidad (mismo id) y sus datos; el dueño anterior ya no
 * conserva control "de origen" sobre `users/{su uid}/**`. Más la bitácora de accesos. Corren contra el emulador:
 *   firebase emulators:exec --only auth,firestore,storage "npm run test:emulator" */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const CLINICA = "uidPrimerDueno"; // el id de la clínica es el uid de su fundador y NO cambia
const DUENO = "uidPrimerDueno";
const NUEVA_ADMIN = "uidNuevaAdministradora";
const COLAB = "uidColaborador";
const RUTA_FOTO = `users/${CLINICA}/pacientes/p1/fotos/radiografias/foto1.jpg`;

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

const miembro = (uid: string, role: string, status = "active") => ({ clinicId: CLINICA, uid, role, status });

beforeEach(async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: DUENO, nombre: "Sonríe X Todos" });
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${DUENO}`), miembro(DUENO, "admin"));
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${NUEVA_ADMIN}`), miembro(NUEVA_ADMIN, "admin"));
    await setDoc(doc(db, `clinicMembers/${CLINICA}_${COLAB}`), miembro(COLAB, "colaborador"));
    await setDoc(doc(db, `users/${CLINICA}/pacientes/p1`), { name: "Paciente" });
    await setDoc(doc(db, `users/${CLINICA}/pacientes/p1/pagos/pg1`), { total: 500 });
    await setDoc(doc(db, `users/${CLINICA}/citas/c1`), { medicoId: "m1", fecha: "2026-12-10" });
    await setDoc(doc(db, `users/${CLINICA}/pacientes/p1/notasEvolucion/n1`), { estado: "firmada", firmadoPorUid: DUENO });
    await setDoc(doc(db, `users/${DUENO}/contactosColegas/k1`), { nombre: "Colega" });
    await uploadBytes(ref(ctx.storage(), RUTA_FOTO), new Uint8Array([1, 2, 3]));
  });
});

describe("transferir la administración", () => {
  it("el dueño puede pasarle la propiedad a un administrador activo", async () => {
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertSucceeds(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: NUEVA_ADMIN }));
  });

  it("un administrador que no es el dueño NO puede quedarse con la propiedad", async () => {
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertFails(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: NUEVA_ADMIN }));
  });

  it("no se puede transferir a alguien que no es administrador activo", async () => {
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertFails(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: COLAB }));
    await assertFails(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: "uidQueNoEsDeLaClinica" }));
  });

  it("un administrador que no es el dueño no puede borrar la clínica", async () => {
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertFails(deleteDoc(doc(db, `clinics/${CLINICA}`)));
  });
});

describe("después de transferir y desactivar al dueño anterior", () => {
  async function transferirYDesactivar() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await updateDoc(doc(db, "clinics", CLINICA), { ownerId: NUEVA_ADMIN });
      await updateDoc(doc(db, `clinicMembers/${CLINICA}_${DUENO}`), { status: "inactivo" });
    });
  }

  it("la clínica conserva su identidad y la nueva administradora ve todo lo anterior", async () => {
    await transferirYDesactivar();
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertSucceeds(getDoc(doc(db, `clinics/${CLINICA}`)));
    await assertSucceeds(getDoc(doc(db, `users/${CLINICA}/pacientes/p1`)));
    await assertSucceeds(getDoc(doc(db, `users/${CLINICA}/pacientes/p1/pagos/pg1`)));
    await assertSucceeds(getDoc(doc(db, `users/${CLINICA}/citas/c1`)));
    await assertSucceeds(getDoc(doc(db, `users/${CLINICA}/pacientes/p1/notasEvolucion/n1`)));
    // la nota firmada sigue conservando su autoría original
    const nota = await getDoc(doc(db, `users/${CLINICA}/pacientes/p1/notasEvolucion/n1`));
    if (nota.data()?.firmadoPorUid !== DUENO) throw new Error("se perdió la autoría de la nota");
  });

  it("el dueño anterior ya no entra a los datos de la clínica", async () => {
    await transferirYDesactivar();
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertFails(getDoc(doc(db, `users/${CLINICA}/pacientes/p1`)));
    await assertFails(getDoc(doc(db, `users/${CLINICA}/pacientes/p1/pagos/pg1`)));
    await assertFails(setDoc(doc(db, `users/${CLINICA}/pacientes/p2`), { name: "Otro" }));
  });

  it("el dueño anterior no puede volver a crearse la membresía ni recuperar la propiedad", async () => {
    await transferirYDesactivar();
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertFails(setDoc(doc(db, `clinicMembers/${CLINICA}_${DUENO}`), miembro(DUENO, "admin")));
    await assertFails(updateDoc(doc(db, `clinicMembers/${CLINICA}_${DUENO}`), { status: "active" }));
    await assertFails(updateDoc(doc(db, `clinics/${CLINICA}`), { ownerId: DUENO }));
  });

  it("el dueño anterior conserva sus datos personales", async () => {
    await transferirYDesactivar();
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertSucceeds(getDoc(doc(db, `users/${DUENO}/contactosColegas/k1`)));
    await assertSucceeds(setDoc(doc(db, `users/${DUENO}/preferenciasConecta/avisos`), { vistoHasta: "2026-12-01" }));
  });

  it("tampoco accede a los archivos de Storage de la clínica", async () => {
    await transferirYDesactivar();
    const storage = testEnv.authenticatedContext(DUENO).storage();
    await assertFails(getBytes(ref(storage, RUTA_FOTO)));
    const nueva = testEnv.authenticatedContext(NUEVA_ADMIN).storage();
    await assertSucceeds(getBytes(ref(nueva, RUTA_FOTO)));
  });
});

describe("mientras sigue siendo el dueño nada cambia", () => {
  it("el dueño vigente conserva todo su acceso", async () => {
    const db = testEnv.authenticatedContext(DUENO).firestore();
    await assertSucceeds(getDoc(doc(db, `users/${CLINICA}/pacientes/p1/pagos/pg1`)));
    await assertSucceeds(setDoc(doc(db, `users/${CLINICA}/pacientes/p2`), { name: "Otro" }));
    const storage = testEnv.authenticatedContext(DUENO).storage();
    await assertSucceeds(getBytes(ref(storage, RUTA_FOTO)));
  });
});

describe("bitácora de accesos", () => {
  const entrada = (actorUid: string, extra: Record<string, unknown> = {}) => ({
    clinicId: CLINICA, accion: "desactivo", objetivoUid: COLAB, actorUid, en: serverTimestamp(), ...extra,
  });

  it("un administrador agrega registros a nombre propio y con la hora del servidor", async () => {
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertSucceeds(setDoc(doc(db, "clinicAccessLog/l1"), entrada(NUEVA_ADMIN)));
  });

  it("no se puede firmar un registro a nombre de otra persona ni con una hora inventada", async () => {
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertFails(setDoc(doc(db, "clinicAccessLog/l1"), entrada(DUENO)));
    await assertFails(setDoc(doc(db, "clinicAccessLog/l2"), entrada(NUEVA_ADMIN, { en: new Date("2020-01-01") })));
  });

  it("un colaborador no escribe ni lee la bitácora", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertFails(setDoc(doc(db, "clinicAccessLog/l1"), entrada(COLAB)));
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "clinicAccessLog/l9"), { clinicId: CLINICA, accion: "aprobo", actorUid: DUENO, en: new Date() });
    });
    await assertFails(getDoc(doc(db, "clinicAccessLog/l9")));
  });

  it("los registros no se editan ni se borran, ni siquiera por un administrador", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "clinicAccessLog/l9"), { clinicId: CLINICA, accion: "aprobo", actorUid: DUENO, en: new Date() });
    });
    const db = testEnv.authenticatedContext(NUEVA_ADMIN).firestore();
    await assertSucceeds(getDoc(doc(db, "clinicAccessLog/l9")));
    await assertFails(updateDoc(doc(db, "clinicAccessLog/l9"), { accion: "otra" }));
    await assertFails(deleteDoc(doc(db, "clinicAccessLog/l9")));
  });

  it("quien acepta una invitación deja constancia de su propia aceptación", async () => {
    const db = testEnv.authenticatedContext(COLAB).firestore();
    await assertSucceeds(
      setDoc(doc(db, "clinicAccessLog/l5"), { clinicId: CLINICA, accion: "acepto_invitacion", objetivoUid: COLAB, actorUid: COLAB, en: serverTimestamp() })
    );
    await assertFails(
      setDoc(doc(db, "clinicAccessLog/l6"), { clinicId: CLINICA, accion: "acepto_invitacion", objetivoUid: DUENO, actorUid: COLAB, en: serverTimestamp() })
    );
  });
});
