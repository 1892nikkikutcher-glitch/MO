/** Respaldo de la clínica — la parte del navegador: pide los datos a `/api/clinicas/respaldo` por páginas, descarga
 * los archivos de Storage (con los permisos de la propia persona, que es administradora) y arma el ZIP.
 * Todo se arma en la memoria del navegador, así que con muchas fotos conviene el aviso de tamaño de la pantalla. */

import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from "fflate";
import { getBytes, ref } from "firebase/storage";
import { auth, storage } from "./firebase";
import {
  csvPacientes,
  nombreArchivoRespaldo,
  rutaEnZip,
  textoLeeme,
  type ArchivoRespaldo,
  type DocumentoRespaldo,
} from "./respaldoClinica";

export type ProgresoRespaldo = { texto: string; fraccion?: number };

export type OpcionesRespaldo = {
  clinicaId: string;
  incluyeArchivos: boolean;
  alProgresar: (p: ProgresoRespaldo) => void;
  /** Devuelve true cuando la persona pulsó «Cancelar». */
  cancelado: () => boolean;
};

export type ResultadoRespaldo = { blob: Blob; nombre: string; omitidos: string[] };

export class RespaldoCancelado extends Error {
  constructor() {
    super("Descarga cancelada.");
  }
}

type RespuestaIndice = {
  nombreClinica: string;
  clinica: unknown;
  integrantes: unknown[];
  colecciones: { nombre: string; anidada: boolean }[];
};
type RespuestaPagina = { documentos: DocumentoRespaldo[]; siguiente: string | null };
type RespuestaArchivos = { archivos: ArchivoRespaldo[]; prefijo: string; siguiente: string | null };

/** Un error que reintentar no arregla (sin permiso, demasiadas descargas, datos inválidos). */
class ErrorDefinitivo extends Error {}

async function llamar<T>(cuerpo: Record<string, unknown>): Promise<T> {
  let ultimoError: Error = new Error("No se pudo descargar el respaldo.");
  for (let intento = 0; intento < 3; intento++) {
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/clinicas/respaldo", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data as T;
      const mensaje = typeof data?.error === "string" ? data.error : "No se pudo descargar el respaldo.";
      // 4xx: reintentar no cambia nada. Solo se reintenta ante fallos del servidor o de la red.
      if (res.status < 500) throw new ErrorDefinitivo(mensaje);
      ultimoError = new Error(mensaje);
    } catch (e) {
      if (e instanceof ErrorDefinitivo) throw e;
      ultimoError = e instanceof Error ? e : ultimoError;
    }
    await new Promise((r) => setTimeout(r, 800 * (intento + 1)));
  }
  throw ultimoError;
}

/** Lista todos los archivos de Storage de la clínica (con su tamaño) para poder avisar cuánto pesa el respaldo. */
export async function listarArchivosClinica(clinicaId: string): Promise<{ archivos: ArchivoRespaldo[]; prefijo: string }> {
  const archivos: ArchivoRespaldo[] = [];
  let prefijo = "";
  let pageToken: string | undefined;
  do {
    const r: RespuestaArchivos = await llamar<RespuestaArchivos>({ accion: "archivos", clinicaId, pageToken });
    archivos.push(...r.archivos);
    prefijo = r.prefijo;
    pageToken = r.siguiente ?? undefined;
  } while (pageToken);
  return { archivos, prefijo };
}

export async function generarRespaldoClinica(opciones: OpcionesRespaldo): Promise<ResultadoRespaldo> {
  const { clinicaId, incluyeArchivos, alProgresar, cancelado } = opciones;
  const revisar = () => {
    if (cancelado()) throw new RespaldoCancelado();
  };

  // Armado del ZIP en streaming: cada pieza se comprime (o se guarda tal cual, las fotos ya vienen comprimidas).
  const partes: Uint8Array[] = [];
  let terminar!: (blob: Blob) => void;
  let fallar!: (e: Error) => void;
  const listo = new Promise<Blob>((res, rej) => {
    terminar = res;
    fallar = rej;
  });
  const zip = new Zip((err, trozo, final) => {
    if (err) return fallar(err);
    partes.push(trozo);
    if (final) terminar(new Blob(partes as BlobPart[], { type: "application/zip" }));
  });
  const agregarTexto = (nombre: string, texto: string) => {
    const f = new ZipDeflate(nombre, { level: 6 });
    zip.add(f);
    f.push(strToU8(texto), true);
  };
  const agregarBinario = (nombre: string, bytes: Uint8Array) => {
    const f = new ZipPassThrough(nombre);
    zip.add(f);
    f.push(bytes, true);
  };

  alProgresar({ texto: "Preparando el respaldo…" });
  const indice = await llamar<RespuestaIndice>({ accion: "indice", clinicaId, incluyeArchivos });
  revisar();

  agregarTexto("datos/clinica.json", JSON.stringify(indice.clinica, null, 2));
  agregarTexto("datos/integrantes.json", JSON.stringify(indice.integrantes, null, 2));

  const conteos: Record<string, number> = {};
  const anidados: Record<string, number> = {};
  const todos: DocumentoRespaldo[] = [];
  for (let i = 0; i < indice.colecciones.length; i++) {
    const { nombre, anidada } = indice.colecciones[i];
    const docs: DocumentoRespaldo[] = [];
    let despuesDe: string | undefined;
    do {
      revisar();
      const pagina = await llamar<RespuestaPagina>({ accion: "pagina", clinicaId, coleccion: nombre, anidada, despuesDe });
      docs.push(...pagina.documentos);
      despuesDe = pagina.siguiente ?? undefined;
      alProgresar({
        texto: `Leyendo ${nombre}… ${docs.length} registro${docs.length === 1 ? "" : "s"}`,
        fraccion: (i + (despuesDe ? 0.5 : 1)) / Math.max(1, indice.colecciones.length),
      });
    } while (despuesDe);
    conteos[nombre] = docs.filter((d) => d.ruta.split("/").length === 2).length;
    anidados[nombre] = docs.length - conteos[nombre];
    agregarTexto(`datos/${nombre}.json`, JSON.stringify(docs, null, 2));
    if (nombre === "pacientes") todos.push(...docs);
  }
  agregarTexto("pacientes.csv", csvPacientes(todos));

  const omitidos: string[] = [];
  let incluidos = 0;
  if (incluyeArchivos) {
    const { archivos, prefijo } = await listarArchivosClinica(clinicaId);
    let hechos = 0;
    const cola = [...archivos];
    const trabajador = async () => {
      for (let a = cola.shift(); a; a = cola.shift()) {
        revisar();
        try {
          const bytes = await getBytes(ref(storage, a.path));
          agregarBinario(rutaEnZip(a.path, prefijo), new Uint8Array(bytes));
          incluidos++;
        } catch {
          omitidos.push(a.path);
        }
        hechos++;
        alProgresar({ texto: `Descargando fotografías y archivos… ${hechos} de ${archivos.length}`, fraccion: hechos / Math.max(1, archivos.length) });
      }
    };
    await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
  }

  const generadoEl = new Date();
  agregarTexto(
    "LEEME.txt",
    textoLeeme({
      nombreClinica: indice.nombreClinica,
      generadoEl,
      generadoPor: auth.currentUser?.email ?? "el administrador",
      conteos,
      anidados,
      archivosIncluidos: incluidos,
      archivosOmitidos: omitidos,
      incluyeArchivos,
    })
  );
  alProgresar({ texto: "Armando el archivo ZIP…", fraccion: 1 });
  zip.end();
  const blob = await listo;
  return { blob, nombre: nombreArchivoRespaldo(indice.nombreClinica, generadoEl), omitidos };
}
