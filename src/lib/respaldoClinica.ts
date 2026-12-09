/** Respaldo descargable de la clínica: la parte pura (sin Firebase, sin red), para poder probarla con Vitest.
 *
 * Qué entra: todo lo que vive bajo `users/{clinicId}` (pacientes con sus subcolecciones, citas, pagos, config…),
 * el documento `clinics/{clinicId}`, los integrantes y, si la persona lo pide, los archivos de Storage (fotos,
 * radiografías, firmas). Qué NO entra, a propósito:
 *  - lo PERSONAL de quien fundó una clínica heredada (su id es su uid, así que `users/{uid}` también guarda sus
 *    contactos de colegas y avisos de Conecta): si la administración pasó a otra persona, esa persona no debe
 *    recibirlos en su respaldo;
 *  - `config/suscripcion` (identificadores de cobro de Stripe): no son datos de la clínica.
 * El formato es JSON plano y CSV para Excel: legible sin MO. */

/** Subcolecciones de `users/{id}` que son de la PERSONA y no de la clínica. */
export const COLECCIONES_PERSONALES = ["contactosColegas", "preferenciasConecta"] as const;

/** Documentos de `config` que no se respaldan (ver arriba). */
export const DOCUMENTOS_EXCLUIDOS = ["config/suscripcion"] as const;

export function esColeccionPersonal(nombre: string): boolean {
  return (COLECCIONES_PERSONALES as readonly string[]).includes(nombre);
}

/** Una ruta relativa a `users/{id}` (ej. "config/suscripcion"). */
export function esDocumentoExcluido(rutaRelativa: string): boolean {
  return (DOCUMENTOS_EXCLUIDOS as readonly string[]).includes(rutaRelativa);
}

export type DocumentoRespaldo = {
  /** Ruta relativa a `users/{clinicId}`, ej. "pacientes/abc/pagos/xyz". */
  ruta: string;
  datos: unknown;
};

export type ArchivoRespaldo = { path: string; size: number };

type ConToDate = { toDate: () => Date };
type ConPath = { path: string; firestore?: unknown };

/** Convierte lo que devuelve Firestore a JSON legible: Timestamp → texto ISO, referencia → su ruta, GeoPoint →
 * {latitud, longitud}, bytes → base64, `undefined` fuera. */
export function valorAJson(valor: unknown): unknown {
  if (valor === null || valor === undefined) return valor === undefined ? undefined : null;
  if (typeof valor === "bigint") return valor.toString();
  if (typeof valor !== "object") return valor;
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map((v) => valorAJson(v) ?? null);
  const o = valor as Record<string, unknown>;
  if (typeof (o as Partial<ConToDate>).toDate === "function") {
    try {
      return (o as unknown as ConToDate).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (typeof o.latitude === "number" && typeof o.longitude === "number" && Object.keys(o).length <= 3) {
    return { latitud: o.latitude, longitud: o.longitude };
  }
  if (typeof (o as Partial<ConPath>).path === "string" && "firestore" in o) return (o as unknown as ConPath).path;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(valor)) return { base64: valor.toString("base64") };
  if (valor instanceof Uint8Array) {
    let binario = "";
    for (const b of valor) binario += String.fromCharCode(b);
    return { base64: typeof btoa === "function" ? btoa(binario) : "" };
  }
  const salida: Record<string, unknown> = {};
  for (const [clave, v] of Object.entries(o)) {
    const convertido = valorAJson(v);
    if (convertido !== undefined) salida[clave] = convertido;
  }
  return salida;
}

/** Una celda de CSV: comillas dobles escapadas y, si empieza con =, +, - o @, un apóstrofo delante para que Excel
 * no la ejecute como fórmula (un nombre de paciente capturado como "=HIPERVINCULO(…)" no debe correr nada). */
export function celdaCsv(valor: unknown): string {
  let texto = valor === null || valor === undefined ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

export function filaCsv(celdas: unknown[]): string {
  return celdas.map(celdaCsv).join(",");
}

/** CSV de pacientes para abrir en Excel (con BOM para que respete los acentos). Solo los documentos de primer nivel
 * de `pacientes`; el detalle completo va en `datos/pacientes.json`. */
export function csvPacientes(docs: DocumentoRespaldo[]): string {
  const filas = [filaCsv(["Nombre", "Teléfono", "Correo", "Fecha de nacimiento", "Fecha de alta", "Notas", "Id"])];
  const pacientes = docs
    .filter((d) => /^pacientes\/[^/]+$/.test(d.ruta))
    .map((d) => ({ id: d.ruta.split("/")[1], p: (d.datos ?? {}) as Record<string, unknown> }))
    .sort((a, b) => String(a.p.name ?? "").localeCompare(String(b.p.name ?? ""), "es"));
  for (const { id, p } of pacientes) {
    filas.push(filaCsv([p.name, p.phone, p.email, p.birthDate, p.createdAt, p.notas, id]));
  }
  return `﻿${filas.join("\r\n")}\r\n`;
}

/** Nombre del archivo ZIP: `respaldo-nombre-de-la-clinica-2026-12-09.zip`, sin acentos ni caracteres raros. */
export function nombreArchivoRespaldo(nombreClinica: string, fecha: Date): string {
  const slug =
    nombreClinica
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "clinica";
  return `respaldo-${slug}-${fecha.toISOString().slice(0, 10)}.zip`;
}

/** Ruta dentro del ZIP para un archivo de Storage: `archivos/` + la ruta sin el prefijo `users/{id}/`, sin que una
 * ruta rara pueda escapar de la carpeta. */
export function rutaEnZip(pathStorage: string, prefijo: string): string {
  const relativa = pathStorage.startsWith(prefijo) ? pathStorage.slice(prefijo.length) : pathStorage;
  const segura = relativa
    .split("/")
    .filter((s) => s && s !== "." && s !== "..")
    .join("/");
  return `archivos/${segura || "sin-nombre"}`;
}

export function formatoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export type ResumenRespaldo = {
  nombreClinica: string;
  generadoEl: Date;
  generadoPor: string;
  /** Documentos de primer nivel por colección (ej. 12 pacientes). */
  conteos: Record<string, number>;
  /** Documentos que cuelgan de ellos (pagos, notas, historia clínica de cada paciente…); ausente = ninguno. */
  anidados?: Record<string, number>;
  archivosIncluidos: number;
  archivosOmitidos: string[];
  incluyeArchivos: boolean;
};

/** El LEEME.txt que va dentro del ZIP: qué hay, cómo abrirlo y qué quedó fuera. Pensado para alguien que no usa MO. */
export function textoLeeme(r: ResumenRespaldo): string {
  const colecciones = Object.entries(r.conteos)
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .map(([nombre, n]) => {
      const dentro = r.anidados?.[nombre] ?? 0;
      const extra = dentro > 0 ? ` (y ${dentro} más que cuelgan de ellos: pagos, notas, historia clínica…)` : "";
      return `  - ${nombre}: ${n} registro${n === 1 ? "" : "s"}${extra}`;
    })
    .join("\r\n");
  const lineas = [
    `RESPALDO DE LA CLÍNICA «${r.nombreClinica}»`,
    `Generado el ${r.generadoEl.toLocaleString("es-MX")} por ${r.generadoPor}.`,
    "",
    "Qué contiene",
    "  - pacientes.csv: la lista de pacientes para abrir en Excel (nombre, teléfono, correo…).",
    "  - datos/: un archivo .json por cada sección de MO (pacientes, citas, pagos, presupuestos, recetas, config…).",
    "    Los datos que viven dentro de cada paciente (pagos, notas de evolución, historia clínica, fotos…) están en",
    "    pacientes.json, cada uno con su «ruta» (ej. pacientes/ID/pagos/ID).",
    "    Ahí también están clinica.json (los datos de la clínica) e integrantes.json (quién tiene acceso a ella).",
    r.incluyeArchivos
      ? `  - archivos/: fotografías, radiografías y firmas (${r.archivosIncluidos} archivo${r.archivosIncluidos === 1 ? "" : "s"}), con la misma estructura que tienen en MO.`
      : "  - No se incluyeron las fotografías ni los archivos (se eligió descargar solo los datos).",
    "",
    "Registros por sección",
    colecciones || "  (sin registros)",
    "",
    "Cómo leerlo",
    "  - Los .json se abren con cualquier editor de texto o con Excel (Datos → Obtener datos → Desde JSON).",
    "  - Las fechas están en formato internacional (2026-12-09T15:30:00.000Z).",
    "",
    "Qué NO incluye, a propósito",
    "  - Datos personales de quien fundó la clínica (contactos de colegas y avisos de MO Conecta).",
    "  - Identificadores de cobro de la suscripción de MO.",
    "  - Los datos de otras clínicas ni los expedientes que otros doctores compartieron contigo por MO Conecta.",
    ...(r.archivosOmitidos.length
      ? ["", `Archivos que no se pudieron descargar (${r.archivosOmitidos.length}):`, ...r.archivosOmitidos.slice(0, 200).map((p) => `  - ${p}`)]
      : []),
    "",
    "Este archivo contiene información médica y personal de tus pacientes. Guárdalo en un lugar seguro, no lo compartas",
    "por medios abiertos y bórralo cuando ya no lo necesites.",
    "",
  ];
  return lineas.join("\r\n");
}
