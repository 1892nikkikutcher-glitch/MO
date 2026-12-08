/** Especialista externo y permisos finos (cobros, lo clínico), con los escenarios de una clínica real (Sonríe X Todos).
 * Corren contra el emulador, nunca contra producción:
 *   firebase emulators:exec --only auth,firestore,storage "npm run test:emulator" */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const CLINICA = "clinicaSonrie";
const OTRA_CLINICA = "otraClinica";
const ADMIN = "uidAdmin";
const RECEPCION = "uidRecepcion";
const RECEPCION_CON_COBROS = "uidRecepcionCobros";
const DENTISTA = "uidDentista";
const DENTISTA_SIN_CLINICO = "uidDentistaSinClinico";
const ESPECIALISTA = "uidEspecialista";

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

const base = `users/${CLINICA}`;
const casoAsignado = `${base}/pacientes/p1`;
const casoAjeno = `${base}/pacientes/p2`;
const FOTO_ASIGNADO = `${casoAsignado}/fotos/radiografias/foto1.jpg`;
const FOTO_AJENO = `${casoAjeno}/fotos/radiografias/foto2.jpg`;
const BYTES = new Uint8Array([1, 2, 3]);

beforeEach(async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: ADMIN, nombre: "Sonríe X Todos" });
    await setDoc(doc(db, "clinics", OTRA_CLINICA), { ownerId: "otroDueno", nombre: "Otra clínica" });
    const miembros: [string, string, Record<string, unknown>][] = [
      [ADMIN, "admin", {}],
      [RECEPCION, "colaborador", {}],
      [RECEPCION_CON_COBROS, "colaborador", { permisoCobros: true }],
      [DENTISTA, "odontologo", {}],
      [DENTISTA_SIN_CLINICO, "odontologo", { permisoClinico: false }],
      [ESPECIALISTA, "especialista", { casosAsignados: ["p1"] }],
    ];
    for (const [uid, role, extra] of miembros) {
      await setDoc(doc(db, `clinicMembers/${CLINICA}_${uid}`), { clinicId: CLINICA, uid, role, status: "active", ...extra });
    }
    // El especialista también trabaja en otra clínica (un profesional en dos clínicas).
    await setDoc(doc(db, `clinicMembers/${OTRA_CLINICA}_${ESPECIALISTA}`), {
      clinicId: OTRA_CLINICA, uid: ESPECIALISTA, role: "odontologo", status: "active",
    });
    for (const p of [casoAsignado, casoAjeno]) {
      await setDoc(doc(db, p), { id: p.split("/").pop(), name: "Paciente" });
      for (const sub of ["historiaClinica/respuestas", "diagnosticos/d1", "planTratamiento/t1", "recetas/r1", "notasEvolucion/nDentista", "pagos/pg1", "presupuestos/b1"]) {
        await setDoc(doc(db, `${p}/${sub}`), sub.startsWith("notas") ? { id: "x", creadoPorUid: DENTISTA } : { id: "x" });
      }
    }
    await setDoc(doc(db, `${base}/citas/c1`), { medicoId: "m1", fecha: "2026-12-10" });
    await setDoc(doc(db, `${base}/config/finanzas`), { porFecha: {} });
    await setDoc(doc(db, `${base}/gastos/g1`), { monto: 10 });
    await uploadBytes(ref(ctx.storage(), FOTO_ASIGNADO), BYTES);
    await uploadBytes(ref(ctx.storage(), FOTO_AJENO), BYTES);
  });
});

const dbDe = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const storageDe = (uid: string) => testEnv.authenticatedContext(uid).storage();

describe("Especialista externo — solo sus casos", () => {
  it("lee el expediente clínico del caso que se le asignó", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertSucceeds(getDoc(doc(db, casoAsignado)));
    for (const sub of ["historiaClinica/respuestas", "diagnosticos/d1", "planTratamiento/t1", "recetas/r1", "notasEvolucion/nDentista"]) {
      await assertSucceeds(getDoc(doc(db, `${casoAsignado}/${sub}`)));
    }
    await assertSucceeds(getBytes(ref(storageDe(ESPECIALISTA), FOTO_ASIGNADO)));
  });

  it("no ve otro paciente de la misma clínica, ni sus notas, ni sus fotos", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertFails(getDoc(doc(db, casoAjeno)));
    await assertFails(getDoc(doc(db, `${casoAjeno}/diagnosticos/d1`)));
    await assertFails(getDoc(doc(db, `${casoAjeno}/notasEvolucion/nDentista`)));
    await assertFails(getBytes(ref(storageDe(ESPECIALISTA), FOTO_AJENO)));
  });

  it("no ve agenda, presupuestos, pagos, gastos, finanzas ni la lista de pacientes", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertFails(getDoc(doc(db, `${base}/citas/c1`)));
    await assertFails(getDoc(doc(db, `${casoAsignado}/presupuestos/b1`)));
    await assertFails(getDoc(doc(db, `${casoAsignado}/pagos/pg1`)));
    await assertFails(getDoc(doc(db, `${base}/gastos/g1`)));
    await assertFails(getDoc(doc(db, `${base}/config/finanzas`)));
    await assertFails(getDocs(collection(db, `${base}/pacientes`)));
  });

  it("puede ver los datos básicos de la clínica a la que pertenece", async () => {
    await assertSucceeds(getDoc(doc(dbDe(ESPECIALISTA), `clinics/${CLINICA}`)));
  });

  it("escribe notas propias en su caso, con su nombre; no en otro caso ni a nombre de otro", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertSucceeds(setDoc(doc(db, `${casoAsignado}/notasEvolucion/nEsp`), { id: "nEsp", creadoPorUid: ESPECIALISTA }));
    await assertSucceeds(updateDoc(doc(db, `${casoAsignado}/notasEvolucion/nEsp`), { texto: "ajuste" }));
    await assertFails(setDoc(doc(db, `${casoAjeno}/notasEvolucion/nEsp2`), { id: "nEsp2", creadoPorUid: ESPECIALISTA }));
    await assertFails(setDoc(doc(db, `${casoAsignado}/notasEvolucion/nFalsa`), { id: "nFalsa", creadoPorUid: DENTISTA }));
    await assertFails(setDoc(doc(db, `${casoAsignado}/notasEvolucion/nSinAutor`), { id: "nSinAutor" }));
  });

  it("no edita ni cambia de autor la nota de otra persona", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertFails(updateDoc(doc(db, `${casoAsignado}/notasEvolucion/nDentista`), { texto: "cambio" }));
    await assertFails(updateDoc(doc(db, `${casoAsignado}/notasEvolucion/nDentista`), { creadoPorUid: ESPECIALISTA }));
  });

  it("no borra nada ni edita diagnósticos, plan o recetas del caso", async () => {
    const db = dbDe(ESPECIALISTA);
    await assertFails(deleteDoc(doc(db, `${casoAsignado}/notasEvolucion/nDentista`)));
    await assertFails(updateDoc(doc(db, `${casoAsignado}/diagnosticos/d1`), { x: 1 }));
    await assertFails(updateDoc(doc(db, `${casoAsignado}/planTratamiento/t1`), { x: 1 }));
    await assertFails(updateDoc(doc(db, `${casoAsignado}/recetas/r1`), { x: 1 }));
    await assertFails(updateDoc(doc(db, casoAsignado), { name: "otro" }));
  });

  it("no se asigna casos, ni permisos, ni cambia su rol", async () => {
    const db = dbDe(ESPECIALISTA);
    const miDoc = doc(db, `clinicMembers/${CLINICA}_${ESPECIALISTA}`);
    await assertFails(updateDoc(miDoc, { casosAsignados: ["p1", "p2"] }));
    await assertFails(updateDoc(miDoc, { role: "admin" }));
    await assertFails(updateDoc(miDoc, { permisoCobros: true }));
  });

  it("quitarle el caso o desactivarlo le corta el acceso al instante", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `clinicMembers/${CLINICA}_${ESPECIALISTA}`), { casosAsignados: [] });
    });
    await assertFails(getDoc(doc(dbDe(ESPECIALISTA), casoAsignado)));
    await assertFails(getBytes(ref(storageDe(ESPECIALISTA), FOTO_ASIGNADO)));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `clinicMembers/${CLINICA}_${ESPECIALISTA}`), { casosAsignados: ["p1"], status: "inactivo" });
    });
    await assertFails(getDoc(doc(dbDe(ESPECIALISTA), casoAsignado)));
    await assertFails(getDoc(doc(dbDe(ESPECIALISTA), `clinics/${CLINICA}`)));
  });

  it("el administrador le asigna y le quita casos", async () => {
    const miembro = doc(dbDe(ADMIN), `clinicMembers/${CLINICA}_${ESPECIALISTA}`);
    await assertSucceeds(updateDoc(miembro, { casosAsignados: ["p1", "p2"] }));
    await assertSucceeds(getDoc(doc(dbDe(ESPECIALISTA), casoAjeno)));
  });

  it("reclamar una invitación no deja auto-asignarse casos ni permisos", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `clinicInvites/${CLINICA}_nuevo@mo.test`), {
        clinicId: CLINICA, email: "nuevo@mo.test", role: "especialista", status: "pending",
      });
    });
    const ctx = testEnv.authenticatedContext("uidNuevo", { email: "nuevo@mo.test" });
    const id = `clinicMembers/${CLINICA}_uidNuevo`;
    const base_ = { clinicId: CLINICA, uid: "uidNuevo", role: "especialista", status: "active" };
    await assertFails(setDoc(doc(ctx.firestore(), id), { ...base_, casosAsignados: ["p1", "p2"] }));
    await assertFails(setDoc(doc(ctx.firestore(), id), { ...base_, permisoCobros: true }));
    await assertSucceeds(setDoc(doc(ctx.firestore(), id), base_));
    // sin casos asignados todavía: no ve nada
    await assertFails(getDoc(doc(ctx.firestore(), casoAsignado)));
  });
});

describe("Profesional en dos clínicas", () => {
  it("es especialista de un caso en una clínica y cirujano dentista en la otra, sin mezclar datos", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `users/${OTRA_CLINICA}/pacientes/q1`), { id: "q1", name: "Otra" });
      await setDoc(doc(ctx.firestore(), `users/${OTRA_CLINICA}/citas/c9`), { medicoId: "m1", fecha: "2026-12-10" });
    });
    const db = dbDe(ESPECIALISTA);
    // en la otra clínica es del equipo: ve su agenda y sus pacientes
    await assertSucceeds(getDoc(doc(db, `users/${OTRA_CLINICA}/pacientes/q1`)));
    await assertSucceeds(getDoc(doc(db, `users/${OTRA_CLINICA}/citas/c9`)));
    // en la primera sigue limitado a su caso
    await assertFails(getDoc(doc(db, `${base}/citas/c1`)));
    await assertFails(getDoc(doc(db, casoAjeno)));
  });
});

describe("Permiso de cobros (recepción)", () => {
  it("recepción sin el permiso no ve ni registra pagos", async () => {
    const db = dbDe(RECEPCION);
    await assertFails(getDoc(doc(db, `${casoAsignado}/pagos/pg1`)));
    await assertFails(setDoc(doc(db, `${casoAsignado}/pagos/nuevo`), { total: 100 }));
    await assertFails(setDoc(doc(db, `${base}/pagosRealizados/nuevo`), { total: 100 }));
  });

  it("recepción con el permiso ve y registra cobros y actualiza los resúmenes", async () => {
    const db = dbDe(RECEPCION_CON_COBROS);
    await assertSucceeds(getDoc(doc(db, `${casoAsignado}/pagos/pg1`)));
    await assertSucceeds(setDoc(doc(db, `${casoAsignado}/pagos/nuevo`), { total: 100 }));
    await assertSucceeds(setDoc(doc(db, `${base}/pagosRealizados/nuevo`), { total: 100 }));
    await assertSucceeds(setDoc(doc(db, `${base}/config/finanzas`), { porFecha: { "2026-12-08": 100 } }));
    await assertSucceeds(setDoc(doc(db, `${base}/config/saldosPendientes`), { porPaciente: {} }));
  });

  it("con el permiso de cobros sigue sin poder corregir/borrar pagos, ver gastos ni tocar otra configuración", async () => {
    const db = dbDe(RECEPCION_CON_COBROS);
    await assertFails(updateDoc(doc(db, `${casoAsignado}/pagos/pg1`), { total: 1 }));
    await assertFails(deleteDoc(doc(db, `${casoAsignado}/pagos/pg1`)));
    await assertFails(updateDoc(doc(db, `${base}/pagosRealizados/nuevo`), { total: 1 }));
    await assertFails(getDoc(doc(db, `${base}/gastos/g1`)));
    await assertFails(setDoc(doc(db, `${base}/config/precios`), { x: 1 }));
  });

  it("recepción no se da a sí misma el permiso de cobros", async () => {
    await assertFails(updateDoc(doc(dbDe(RECEPCION), `clinicMembers/${CLINICA}_${RECEPCION}`), { permisoCobros: true }));
  });

  it("el administrador corrige pagos como siempre", async () => {
    await assertSucceeds(updateDoc(doc(dbDe(ADMIN), `${casoAsignado}/pagos/pg1`), { total: 50 }));
  });
});

describe("Permiso de lo clínico", () => {
  it("por defecto el cirujano dentista ve y escribe lo clínico (como siempre)", async () => {
    const db = dbDe(DENTISTA);
    await assertSucceeds(getDoc(doc(db, `${casoAsignado}/diagnosticos/d1`)));
    await assertSucceeds(setDoc(doc(db, `${casoAsignado}/notasEvolucion/nD2`), { id: "nD2", creadoPorUid: DENTISTA }));
    await assertSucceeds(getBytes(ref(storageDe(DENTISTA), FOTO_ASIGNADO)));
  });

  it("con permisoClinico en falso no ve ni escribe lo clínico, pero conserva agenda y pacientes", async () => {
    const db = dbDe(DENTISTA_SIN_CLINICO);
    await assertFails(getDoc(doc(db, `${casoAsignado}/diagnosticos/d1`)));
    await assertFails(getDoc(doc(db, `${casoAsignado}/notasEvolucion/nDentista`)));
    await assertFails(getDoc(doc(db, `${casoAsignado}/historiaClinica/respuestas`)));
    await assertFails(setDoc(doc(db, `${casoAsignado}/notasEvolucion/nD3`), { id: "nD3", creadoPorUid: DENTISTA_SIN_CLINICO }));
    await assertFails(getBytes(ref(storageDe(DENTISTA_SIN_CLINICO), FOTO_ASIGNADO)));
    await assertSucceeds(getDoc(doc(db, `${base}/citas/c1`)));
    await assertSucceeds(getDoc(doc(db, casoAsignado)));
  });

  it("el administrador quita y devuelve el permiso", async () => {
    const miembro = doc(dbDe(ADMIN), `clinicMembers/${CLINICA}_${DENTISTA}`);
    await assertSucceeds(updateDoc(miembro, { permisoClinico: false }));
    await assertFails(getDoc(doc(dbDe(DENTISTA), `${casoAsignado}/diagnosticos/d1`)));
    await assertSucceeds(updateDoc(miembro, { permisoClinico: true }));
    await assertSucceeds(getDoc(doc(dbDe(DENTISTA), `${casoAsignado}/diagnosticos/d1`)));
  });
});

describe("Escenarios generales de la clínica", () => {
  it("recepción agenda sin ver finanzas (sin permiso de cobros)", async () => {
    const db = dbDe(RECEPCION);
    await assertSucceeds(setDoc(doc(db, `${base}/citas/cNueva`), { medicoId: "m1", fecha: "2026-12-11" }));
    await assertFails(getDoc(doc(db, `${base}/gastos/g1`)));
    await assertFails(getDoc(doc(db, `${casoAsignado}/pagos/pg1`)));
  });

  it("una nota firmada por el odontólogo conserva su autoría y no la reescribe un tercero", async () => {
    const db = dbDe(DENTISTA);
    const nota = doc(db, `${casoAsignado}/notasEvolucion/nFirma`);
    await assertSucceeds(setDoc(nota, { id: "nFirma", creadoPorUid: DENTISTA, estado: "borrador" }));
    await assertSucceeds(updateDoc(nota, { estado: "firmada", firmadoPorUid: DENTISTA, firmadoEn: serverTimestamp() }));
    await assertFails(updateDoc(doc(dbDe(ESPECIALISTA), `${casoAsignado}/notasEvolucion/nFirma`), { texto: "x" }));
    await assertFails(deleteDoc(nota));
  });
});
