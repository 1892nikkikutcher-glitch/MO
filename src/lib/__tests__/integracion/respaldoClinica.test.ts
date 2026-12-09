/** Respaldo de la clínica: solo el administrador activo lo descarga; trae TODO lo de su clínica (también lo que cuelga
 * de cada paciente, en varias páginas), nada de otra clínica y nada personal. Contra el emulador, con cuentas ficticias. */

import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
});

const archivosEnBucket = vi.hoisted(() => ({ lista: [] as { name: string; metadata: { size?: string } }[] }));

vi.mock("../../firebaseAdmin", async () => {
  const { getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-mo-local" });
  return {
    dbAdmin: getFirestore(app),
    authAdmin: {},
    bucketAdmin: { getFiles: async () => [archivosEnBucket.lista, null] },
  };
});

const sesion = vi.hoisted(() => ({ actual: { uid: "", email: "" as string | null, emailVerificado: true } }));
vi.mock("../../adminAuth", () => ({ verificarSesion: async () => sesion.actual }));

import { NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { dbAdmin } from "../../firebaseAdmin";
import { POST } from "../../../app/api/clinicas/respaldo/route";
import type { DocumentoRespaldo } from "../../respaldoClinica";

const CLINICA = `clinica-respaldo-${Date.now()}`;
const OTRA = `${CLINICA}-otra`;
const PACIENTES = 55; // más de una página (40) para probar el paginado

const como = (uid: string) => {
  sesion.actual = { uid, email: `${uid}@ejemplo.com`, emailVerificado: true };
};
const pedir = async (cuerpo: Record<string, unknown>) => {
  const res = await POST(new NextRequest("http://localhost/api/clinicas/respaldo", { method: "POST", body: JSON.stringify(cuerpo) }));
  return { estado: res.status, json: (await res.json()) as Record<string, any> };
};
const miembro = (uid: string, datos: Record<string, unknown>, clinicaId = CLINICA) =>
  dbAdmin.collection("clinicMembers").doc(`${clinicaId}_${uid}`).set({ clinicId: clinicaId, uid, status: "active", ...datos });

async function leerTodo(coleccion: string, anidada: boolean): Promise<DocumentoRespaldo[]> {
  const docs: DocumentoRespaldo[] = [];
  let despuesDe: string | undefined;
  do {
    const { estado, json } = await pedir({ accion: "pagina", clinicaId: CLINICA, coleccion, anidada, despuesDe });
    expect(estado).toBe(200);
    docs.push(...(json.documentos as DocumentoRespaldo[]));
    despuesDe = json.siguiente ?? undefined;
  } while (despuesDe);
  return docs;
}

beforeAll(async () => {
  await dbAdmin.collection("clinics").doc(CLINICA).set({ nombre: "Clínica de prueba", ownerId: "admin" });
  await miembro("admin", { role: "admin" });
  await miembro("recepcion", { role: "colaborador", permisoCobros: true });
  await miembro("cirujano", { role: "odontologo" });
  await miembro("especialista", { role: "especialista" });
  await miembro("exAdmin", { role: "admin", status: "inactivo" });
  await miembro("adminDeOtra", { role: "admin" }, OTRA);
  await miembro("limitado", { role: "admin" });

  const base = dbAdmin.collection("users").doc(CLINICA);
  for (let i = 0; i < PACIENTES; i++) {
    const id = `p${String(i).padStart(3, "0")}`;
    const ref = base.collection("pacientes").doc(id);
    await ref.set({ name: `Paciente ${i}`, phone: "7220000000", alta: Timestamp.fromDate(new Date("2026-12-01T10:00:00Z")) });
    await ref.collection("pagos").doc("pg1").set({ monto: 100 + i });
    if (i % 10 === 0) await ref.collection("historiaClinica").doc("respuestas").set({ alergias: "ninguna" });
  }
  for (const id of ["c1", "c2", "c3"]) await base.collection("citas").doc(id).set({ fecha: "2026-12-10" });
  await base.collection("config").doc("horario").set({ inicio: "09:00" });
  await base.collection("config").doc("suscripcion").set({ stripeCustomerId: "cus_SECRETO" });
  await base.collection("contactosColegas").doc("x").set({ nombre: "Colega personal" });
  await base.collection("preferenciasConecta").doc("avisos").set({ vistoHasta: "2026-12-01" });
  await dbAdmin.collection("users").doc(OTRA).collection("pacientes").doc("ajeno").set({ name: "De otra clínica" });
});

describe("respaldo: quién puede pedirlo", () => {
  it.each([["recepcion"], ["cirujano"], ["especialista"], ["exAdmin"], ["adminDeOtra"], ["desconocido"]])("%s no", async (uid) => {
    como(uid);
    for (const cuerpo of [
      { accion: "indice", clinicaId: CLINICA },
      { accion: "pagina", clinicaId: CLINICA, coleccion: "pacientes", anidada: true },
      { accion: "archivos", clinicaId: CLINICA },
    ]) {
      expect((await pedir(cuerpo)).estado).toBe(403);
    }
  });

  it("sin cuerpo válido responde 400", async () => {
    como("admin");
    expect((await pedir({ accion: "otra-cosa" })).estado).toBe(400);
  });
});

describe("respaldo: lo que recibe el administrador", () => {
  it("el índice lista las colecciones de la clínica, sin lo personal, e integrantes de esa clínica", async () => {
    como("admin");
    const { estado, json } = await pedir({ accion: "indice", clinicaId: CLINICA, incluyeArchivos: true });
    expect(estado).toBe(200);
    expect(json.nombreClinica).toBe("Clínica de prueba");
    const nombres = (json.colecciones as { nombre: string; anidada: boolean }[]).map((c) => c.nombre);
    expect(nombres).toEqual(["citas", "config", "pacientes"]);
    expect((json.colecciones as { nombre: string; anidada: boolean }[]).find((c) => c.nombre === "pacientes")?.anidada).toBe(true);
    expect((json.colecciones as { nombre: string; anidada: boolean }[]).find((c) => c.nombre === "citas")?.anidada).toBe(false);
    const uids = (json.integrantes as { uid: string }[]).map((m) => m.uid).sort();
    expect(uids).toEqual(["admin", "cirujano", "especialista", "exAdmin", "limitado", "recepcion"]);
  });

  it("cada respaldo queda anotado en la bitácora de accesos", async () => {
    const registros = await dbAdmin.collection("clinicAccessLog").where("clinicId", "==", CLINICA).where("accion", "==", "descargo_respaldo").get();
    expect(registros.size).toBeGreaterThanOrEqual(1);
    const r = registros.docs[0].data();
    expect(r.actorUid).toBe("admin");
    expect(r.detalle).toBe("con fotografías y archivos");
    expect(r.en).toBeTruthy();
  });

  it("trae todos los pacientes con lo que cuelga de ellos, en varias páginas y sin repetir", async () => {
    como("admin");
    const docs = await leerTodo("pacientes", true);
    const rutas = docs.map((d) => d.ruta);
    expect(new Set(rutas).size).toBe(rutas.length);
    expect(rutas.filter((r) => /^pacientes\/[^/]+$/.test(r))).toHaveLength(PACIENTES);
    expect(rutas.filter((r) => /\/pagos\/pg1$/.test(r))).toHaveLength(PACIENTES);
    expect(rutas.filter((r) => /\/historiaClinica\/respuestas$/.test(r))).toHaveLength(Math.ceil(PACIENTES / 10));
    const primero = docs.find((d) => d.ruta === "pacientes/p000")!;
    expect((primero.datos as { alta: string }).alta).toBe("2026-12-01T10:00:00.000Z");
  });

  it("trae las colecciones sin anidados y deja fuera la suscripción", async () => {
    como("admin");
    expect(await leerTodo("citas", false)).toHaveLength(3);
    const config = await leerTodo("config", false);
    expect(config.map((d) => d.ruta)).toEqual(["config/horario"]);
    expect(JSON.stringify(config)).not.toContain("cus_SECRETO");
  });

  it("no entrega lo personal ni lo de otra clínica", async () => {
    como("admin");
    expect(await leerTodo("contactosColegas", false)).toEqual([]);
    expect(await leerTodo("preferenciasConecta", false)).toEqual([]);
    expect(await leerTodo("../" + OTRA + "/pacientes", true)).toEqual([]);
    const todo = JSON.stringify(await leerTodo("pacientes", true));
    expect(todo).not.toContain("De otra clínica");
  });

  it("lista los archivos de Storage sin carpetas vacías ni lo personal", async () => {
    como("admin");
    archivosEnBucket.lista = [
      { name: `users/${CLINICA}/pacientes/p000/fotos/perfil/a.jpg`, metadata: { size: "2048" } },
      { name: `users/${CLINICA}/pacientes/p000/fotos/`, metadata: {} },
      { name: `users/${CLINICA}/contactosColegas/secreto.txt`, metadata: { size: "10" } },
    ];
    const { estado, json } = await pedir({ accion: "archivos", clinicaId: CLINICA });
    expect(estado).toBe(200);
    expect(json.prefijo).toBe(`users/${CLINICA}/`);
    expect(json.archivos).toEqual([{ path: `users/${CLINICA}/pacientes/p000/fotos/perfil/a.jpg`, size: 2048 }]);
  });
});

describe("respaldo: freno de descargas", () => {
  it("la séptima solicitud de respaldo en una hora se rechaza", async () => {
    como("limitado");
    const estados: number[] = [];
    for (let i = 0; i < 7; i++) estados.push((await pedir({ accion: "indice", clinicaId: CLINICA })).estado);
    expect(estados.slice(0, 6)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(estados[6]).toBe(429);
  });
});
