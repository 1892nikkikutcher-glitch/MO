/** Respaldo de la clínica — la parte que lee Firestore y Storage con el Admin SDK. Nunca se usa desde el cliente.
 * Quien llama (la ruta `/api/clinicas/respaldo`) ya comprobó que la sesión es la del administrador activo.
 *
 * Se lee por PÁGINAS para no chocar con los límites de Vercel (tiempo y tamaño de respuesta): el navegador pide el
 * índice, luego una página tras otra de cada colección, y arma el ZIP. Lo que es de la persona (contactos de
 * colegas, avisos de Conecta) y la suscripción no se leen (ver `respaldoClinica.ts`). */

import { FieldPath, type CollectionReference, type DocumentReference } from "firebase-admin/firestore";
import { bucketAdmin, dbAdmin } from "./firebaseAdmin";
import { rutaDatosClinica } from "./clinicaId";
import {
  esColeccionPersonal,
  esDocumentoExcluido,
  valorAJson,
  type ArchivoRespaldo,
  type DocumentoRespaldo,
} from "./respaldoClinica";

/** Tope de bytes de JSON por respuesta (Vercel corta en ~4.5 MB). */
const TOPE_BYTES_PAGINA = 3_000_000;
const DOCS_POR_PAGINA = 40;
const DOCS_EN_PARALELO = 6;
const ARCHIVOS_POR_PAGINA = 1000;

export type ColeccionRespaldo = { nombre: string; anidada: boolean };

export type IndiceRespaldo = {
  nombreClinica: string;
  clinica: unknown;
  integrantes: unknown[];
  colecciones: ColeccionRespaldo[];
};

function raizClinica(clinicId: string) {
  return dbAdmin.doc(rutaDatosClinica(clinicId));
}

/** ¿Algún documento de esta muestra tiene subcolecciones? Se mira una muestra chica: el resto de colecciones no
 * tienen anidados (ver las reglas de Firestore); si algún día aparecen, la muestra los detecta. */
async function tieneAnidados(col: CollectionReference): Promise<boolean> {
  const muestra = await col.limit(3).get();
  for (const d of muestra.docs) {
    const sub = (await d.ref.listCollections()).filter((c) => !esColeccionPersonal(c.id));
    if (sub.length) return true;
  }
  return false;
}

export async function indiceRespaldo(clinicId: string): Promise<IndiceRespaldo> {
  const [clinicaSnap, integrantesSnap, colecciones] = await Promise.all([
    dbAdmin.collection("clinics").doc(clinicId).get(),
    dbAdmin.collection("clinicMembers").where("clinicId", "==", clinicId).get(),
    raizClinica(clinicId).listCollections(),
  ]);
  const clinica = (valorAJson(clinicaSnap.data() ?? {}) ?? {}) as Record<string, unknown>;
  const visibles = colecciones.filter((c) => !esColeccionPersonal(c.id));
  const detalle = await Promise.all(
    visibles.map(async (c) => ({ nombre: c.id, anidada: c.id === "pacientes" ? true : await tieneAnidados(c) }))
  );
  return {
    nombreClinica: typeof clinica.nombre === "string" && clinica.nombre ? clinica.nombre : "Mi clínica",
    clinica,
    integrantes: integrantesSnap.docs.map((d) => ({ id: d.id, ...(valorAJson(d.data()) as object) })),
    colecciones: detalle.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  };
}

/** Vuelca un documento y, si se pide, todo lo que cuelga de él (subcolecciones a cualquier profundidad). */
async function volcarDocumento(
  ref: DocumentReference,
  rutaRelativa: string,
  datos: unknown,
  anidada: boolean,
  salida: DocumentoRespaldo[]
): Promise<void> {
  if (esDocumentoExcluido(rutaRelativa)) return;
  salida.push({ ruta: rutaRelativa, datos: valorAJson(datos) });
  if (!anidada) return;
  const subcolecciones = await ref.listCollections();
  for (const sub of subcolecciones) {
    const snap = await sub.get();
    for (const hijo of snap.docs) {
      await volcarDocumento(hijo.ref, `${rutaRelativa}/${sub.id}/${hijo.id}`, hijo.data(), true, salida);
    }
  }
}

export type PaginaRespaldo = { documentos: DocumentoRespaldo[]; siguiente: string | null };

/** Una página de una colección de nivel superior, ordenada por id. `despuesDe` es el id del último documento de la
 * página anterior. La página se corta al llegar al tope de tamaño aunque falten documentos: `siguiente` dice
 * por dónde seguir (null = ya no hay más). */
export async function paginaColeccion(
  clinicId: string,
  coleccion: string,
  anidada: boolean,
  despuesDe?: string
): Promise<PaginaRespaldo> {
  if (!coleccion || coleccion.includes("/") || esColeccionPersonal(coleccion)) return { documentos: [], siguiente: null };
  let consulta = raizClinica(clinicId).collection(coleccion).orderBy(FieldPath.documentId()).limit(DOCS_POR_PAGINA);
  if (despuesDe) consulta = consulta.startAfter(despuesDe);
  const snap = await consulta.get();

  const documentos: DocumentoRespaldo[] = [];
  let bytes = 0;
  let ultimo: string | null = null;
  for (let i = 0; i < snap.docs.length; i += DOCS_EN_PARALELO) {
    const lote = snap.docs.slice(i, i + DOCS_EN_PARALELO);
    const porDoc = await Promise.all(
      lote.map(async (d) => {
        const salida: DocumentoRespaldo[] = [];
        await volcarDocumento(d.ref, `${coleccion}/${d.id}`, d.data(), anidada, salida);
        return salida;
      })
    );
    for (let j = 0; j < lote.length; j++) {
      documentos.push(...porDoc[j]);
      bytes += JSON.stringify(porDoc[j]).length;
      ultimo = lote[j].id;
    }
    if (bytes >= TOPE_BYTES_PAGINA && i + DOCS_EN_PARALELO < snap.docs.length) {
      return { documentos, siguiente: ultimo };
    }
  }
  return { documentos, siguiente: snap.size < DOCS_POR_PAGINA ? null : ultimo };
}

export type PaginaArchivos = { archivos: ArchivoRespaldo[]; prefijo: string; siguiente: string | null };

/** Lista los archivos de Storage de la clínica (`users/{id}/…`), una página de hasta 1000 por llamada. */
export async function paginaArchivos(clinicId: string, pageToken?: string): Promise<PaginaArchivos> {
  const prefijo = `${rutaDatosClinica(clinicId)}/`;
  const [archivos, siguienteConsulta] = await bucketAdmin.getFiles({
    prefix: prefijo,
    maxResults: ARCHIVOS_POR_PAGINA,
    autoPaginate: false,
    ...(pageToken ? { pageToken } : {}),
  });
  const lista: ArchivoRespaldo[] = [];
  for (const f of archivos) {
    if (f.name.endsWith("/")) continue;
    // Las carpetas de lo personal (contactos, avisos) no guardan archivos, pero por si acaso no se listan.
    const relativa = f.name.slice(prefijo.length);
    if (esColeccionPersonal(relativa.split("/")[0] ?? "")) continue;
    lista.push({ path: f.name, size: Number(f.metadata.size ?? 0) });
  }
  const token = (siguienteConsulta as { pageToken?: string } | null | undefined)?.pageToken;
  return { archivos: lista, prefijo, siguiente: token ?? null };
}
