/** NOM-004: una nota de evolución firmada no se altera ni se borra — ni por el administrador ni por el dueño de la
 * cuenta —; solo admite aclaraciones nuevas al final. Corren contra el emulador, nunca contra producción:
 *   firebase emulators:exec --only auth,firestore,storage "npm run test:emulator" */

import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { crearEntornoDePrueba } from "./setup";

let testEnv: RulesTestEnvironment;

const CLINICA = "clinicaDueno"; // el dueño de la cuenta (no tiene documento de miembro: entra por ser el dueño)
const ADMIN = "uidAdmin";
const DENTISTA = "uidCirujanoDentista";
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

const paciente = `users/${CLINICA}/pacientes/p1`;
const ruta = (id: string) => `${paciente}/notasEvolucion/${id}`;

const aclaracion = (n: number) => ({
  id: `acl${n}`,
  motivo: "Dato omitido",
  contenido: `Aclaración ${n}`,
  autorUid: ADMIN,
  autorNombre: "admin@clinica.mx",
  fecha: "2026-12-06T10:00:00.000Z",
});

const notaBase = {
  id: "x",
  version: 2,
  revision: 3,
  narrativa: { texto: "Limpieza dental.", editadaManualmente: false },
  aclaraciones: [] as ReturnType<typeof aclaracion>[],
  creadoPorUid: DENTISTA,
  creadoEn: "2026-12-06T09:00:00.000Z",
  actualizadoEn: "2026-12-06T09:30:00.000Z",
};

beforeEach(async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clinics", CLINICA), { ownerId: CLINICA, nombre: "Clínica de prueba" });
    for (const [uid, role] of [[ADMIN, "admin"], [DENTISTA, "odontologo"]] as const) {
      await setDoc(doc(db, `clinicMembers/${CLINICA}_${uid}`), { clinicId: CLINICA, uid, role, status: "active" });
    }
    await setDoc(doc(db, paciente), { id: "p1", name: "Paciente de prueba" });
    await setDoc(doc(db, ruta("borrador")), { ...notaBase, id: "borrador", estado: "borrador" });
    await setDoc(doc(db, ruta("revision")), { ...notaBase, id: "revision", estado: "lista_revision" });
    await setDoc(doc(db, ruta("firmada")), {
      ...notaBase,
      id: "firmada",
      estado: "firmada",
      firmadoPorUid: DENTISTA,
      firmadoEn: Timestamp.fromDate(new Date("2026-12-06T09:31:00Z")),
    });
    await setDoc(doc(db, ruta("conAclaracion")), {
      ...notaBase,
      id: "conAclaracion",
      estado: "con_aclaracion",
      aclaraciones: [aclaracion(1)],
      firmadoPorUid: DENTISTA,
      firmadoEn: Timestamp.fromDate(new Date("2026-12-06T09:31:00Z")),
    });
    // Una nota anterior al formato nuevo (sin `estado`) y una administrativa: no están selladas.
    await setDoc(doc(db, ruta("legada")), { id: "legada", fecha: "2026-01-02", medico: "Dr. Luis", subjetivo: "Dolor" });
    await setDoc(doc(db, ruta("admin")), { id: "admin", version: 2, tipo: "administrativa", motivo: "no_asistio" });
  });
});

const como = (uid: string) => testEnv.authenticatedContext(uid).firestore();
const QUIENES = [
  ["el dueño de la cuenta", CLINICA],
  ["el administrador", ADMIN],
  ["el cirujano dentista", DENTISTA],
] as const;

describe.each(QUIENES)("notas de evolución — %s", (_nombre, uid) => {
  it("puede leer, crear y editar borradores", async () => {
    const db = como(uid);
    await assertSucceeds(getDoc(doc(db, ruta("firmada"))));
    await assertSucceeds(setDoc(doc(db, ruta("nueva")), { ...notaBase, id: "nueva", estado: "borrador" }));
    await assertSucceeds(updateDoc(doc(db, ruta("borrador")), { "narrativa.texto": "Cambio", revision: 4 }));
    await assertSucceeds(updateDoc(doc(db, ruta("revision")), { estado: "borrador" }));
  });

  it("puede firmar un borrador: él mismo, con la hora del servidor", async () => {
    const db = como(uid);
    await assertSucceeds(
      setDoc(doc(db, ruta("borrador")), {
        ...notaBase,
        id: "borrador",
        estado: "firmada",
        firmadoPorUid: uid,
        firmante: { nombre: "Dra. Ana Ruiz", cedulaProfesional: "1234567" },
        firmadoEn: serverTimestamp(),
      })
    );
  });

  it("no puede firmar a nombre de otra persona", async () => {
    const db = como(uid);
    await assertFails(
      setDoc(doc(db, ruta("borrador")), { ...notaBase, id: "borrador", estado: "firmada", firmadoPorUid: EXTRANO, firmadoEn: serverTimestamp() })
    );
  });

  it("no puede firmar con una fecha inventada", async () => {
    const db = como(uid);
    await assertFails(
      setDoc(doc(db, ruta("borrador")), {
        ...notaBase,
        id: "borrador",
        estado: "firmada",
        firmadoPorUid: uid,
        firmadoEn: Timestamp.fromDate(new Date("2020-01-01T00:00:00Z")),
      })
    );
  });

  it("no puede saltarse la firma marcando una nota como 'con aclaración' directamente", async () => {
    const db = como(uid);
    await assertFails(updateDoc(doc(db, ruta("borrador")), { estado: "con_aclaracion", firmadoPorUid: uid, firmadoEn: serverTimestamp() }));
  });

  it("NO puede cambiar el contenido de una nota firmada", async () => {
    const db = como(uid);
    await assertFails(updateDoc(doc(db, ruta("firmada")), { "narrativa.texto": "Otra cosa" }));
    await assertFails(setDoc(doc(db, ruta("firmada")), { ...notaBase, id: "firmada", estado: "firmada", narrativa: { texto: "Reescrita" } }));
  });

  it("NO puede quitarle la firma ni cambiar quién la firmó", async () => {
    const db = como(uid);
    await assertFails(updateDoc(doc(db, ruta("firmada")), { estado: "borrador" }));
    await assertFails(updateDoc(doc(db, ruta("firmada")), { firmadoPorUid: EXTRANO }));
    await assertFails(updateDoc(doc(db, ruta("firmada")), { firmante: { nombre: "Otra persona" } }));
  });

  it("NO puede borrar una nota firmada (ni la que ya tiene aclaración)", async () => {
    const db = como(uid);
    await assertFails(deleteDoc(doc(db, ruta("firmada"))));
    await assertFails(deleteDoc(doc(db, ruta("conAclaracion"))));
  });

  it("puede agregar una aclaración a una nota firmada y luego otra", async () => {
    const db = como(uid);
    await assertSucceeds(
      updateDoc(doc(db, ruta("firmada")), {
        aclaraciones: [aclaracion(1)],
        estado: "con_aclaracion",
        actualizadoEn: "2026-12-06T11:00:00.000Z",
      })
    );
    await assertSucceeds(
      updateDoc(doc(db, ruta("conAclaracion")), {
        aclaraciones: [aclaracion(1), aclaracion(2)],
        estado: "con_aclaracion",
        actualizadoEn: "2026-12-06T11:05:00.000Z",
      })
    );
  });

  it("la aclaración no puede venir acompañada de otro cambio, ni quitar o reescribir las anteriores", async () => {
    const db = como(uid);
    // Otro campo cambiado a la vez.
    await assertFails(
      updateDoc(doc(db, ruta("conAclaracion")), {
        aclaraciones: [aclaracion(1), aclaracion(2)],
        estado: "con_aclaracion",
        "narrativa.texto": "Reescrita",
      })
    );
    // Quitar una aclaración.
    await assertFails(updateDoc(doc(db, ruta("conAclaracion")), { aclaraciones: [], estado: "con_aclaracion" }));
    // Reescribir la anterior al agregar la nueva.
    await assertFails(
      updateDoc(doc(db, ruta("conAclaracion")), {
        aclaraciones: [{ ...aclaracion(1), contenido: "Cambiada" }, aclaracion(2)],
        estado: "con_aclaracion",
      })
    );
    // "Aclarar" sin agregar nada nuevo.
    await assertFails(updateDoc(doc(db, ruta("conAclaracion")), { aclaraciones: [aclaracion(1)], estado: "con_aclaracion" }));
  });

  it("las notas anteriores al formato nuevo y las administrativas siguen editándose igual que antes", async () => {
    const db = como(uid);
    await assertSucceeds(updateDoc(doc(db, ruta("legada")), { subjetivo: "Dolor leve" }));
    await assertSucceeds(updateDoc(doc(db, ruta("admin")), { notaLibre: "Llamó para avisar" }));
  });
});

describe("el candado de las notas firmadas no estorba al resto de la cuenta del dueño", () => {
  it("el dueño sigue creando, editando y borrando pacientes, citas, presupuestos, historia clínica y configuración", async () => {
    const db = como(CLINICA);
    await assertSucceeds(setDoc(doc(db, `users/${CLINICA}/pacientes/p2`), { id: "p2", name: "Otro paciente" }));
    await assertSucceeds(setDoc(doc(db, `${paciente}/presupuestos/b1`), { id: "b1", total: 500 }));
    await assertSucceeds(updateDoc(doc(db, `${paciente}/presupuestos/b1`), { total: 600 }));
    await assertSucceeds(setDoc(doc(db, `${paciente}/historiaClinica/respuestas`), { alergias: "ninguna" }));
    await assertSucceeds(setDoc(doc(db, `${paciente}/recetas/r1`), { id: "r1" }));
    await assertSucceeds(setDoc(doc(db, `users/${CLINICA}/citas/c1`), { fecha: "2026-12-10" }));
    await assertSucceeds(setDoc(doc(db, `users/${CLINICA}/config/perfilDoctor`), { nombre: "Dra. Ana" }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(db, `${paciente}/presupuestos/b1`)));
    await assertSucceeds(deleteDoc(doc(db, `users/${CLINICA}/citas/c1`)));
  });

  it("nadie escribe en la cuenta de otra persona", async () => {
    await assertFails(setDoc(doc(como(EXTRANO), `users/${CLINICA}/citas/c1`), { fecha: "2026-12-10" }));
  });
});

describe("quién puede borrar lo que aún no está firmado", () => {
  it("el administrador y el dueño borran borradores; el cirujano dentista no", async () => {
    await assertSucceeds(deleteDoc(doc(como(ADMIN), ruta("borrador"))));
    await assertSucceeds(deleteDoc(doc(como(CLINICA), ruta("revision"))));
    await assertFails(deleteDoc(doc(como(DENTISTA), ruta("legada"))));
  });

  it("una persona ajena a la clínica no puede leer ni escribir notas", async () => {
    const db = como(EXTRANO);
    await assertFails(getDoc(doc(db, ruta("firmada"))));
    await assertFails(setDoc(doc(db, ruta("nueva")), { ...notaBase, id: "nueva", estado: "borrador" }));
    await assertFails(updateDoc(doc(db, ruta("borrador")), { revision: 9 }));
  });
});
