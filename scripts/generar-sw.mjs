// Genera public/sw.js a partir de scripts/sw-plantilla.js, justo después de `next build`
// (ver "build" en package.json). Lee lo que Next acaba de producir en .next/static para que el service
// worker precargue TODOS los archivos de esta versión: así MO abre sin internet y también funcionan las
// pestañas que se cargan bajo demanda (PDF, Excel, etc.).
//
// Es el mismo patrón que next-sitemap: escribe en public/ después del build, y Vercel lo publica.
//
//   node scripts/generar-sw.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const estatico = join(raiz, ".next", "static");
const idBuild = join(raiz, ".next", "BUILD_ID");

/** Extensiones que el navegador necesita para pintar y ejecutar la app. Los .map (depuración) se omiten. */
const EXTENSIONES = new Set([".js", ".css", ".woff", ".woff2", ".png", ".webp", ".svg", ".ico", ".jpg", ".jpeg"]);

function listar(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...listar(ruta));
    else salida.push(ruta);
  }
  return salida;
}

export function urlsDePrecache(archivos, base) {
  const urls = [];
  for (const archivo of archivos) {
    const punto = archivo.lastIndexOf(".");
    if (punto === -1 || !EXTENSIONES.has(archivo.slice(punto).toLowerCase())) continue;
    const rel = relative(base, archivo).split(sep).join("/");
    if (rel.startsWith("development/")) continue; // artefactos de `next dev`, nunca de producción
    urls.push("/_next/static/" + encodeURI(rel));
  }
  return urls.sort();
}

const LINEA_VERSION = 'const VERSION = "__VERSION__";';
const LINEA_PRECACHE = "const PRECACHE = __PRECACHE__;";

export function armarSw(plantilla, version, urls) {
  // Se reemplazan las líneas de código completas (no cualquier aparición del marcador, que también puede salir en
  // un comentario) y se verifica que ambas existan: un sw.js con marcadores sin sustituir rompería la instalación.
  if (!plantilla.includes(LINEA_VERSION) || !plantilla.includes(LINEA_PRECACHE)) {
    throw new Error("La plantilla del service worker no tiene las líneas de VERSION y PRECACHE esperadas.");
  }
  return plantilla
    .replace(LINEA_VERSION, () => `const VERSION = ${JSON.stringify(version)};`)
    .replace(LINEA_PRECACHE, () => `const PRECACHE = ${JSON.stringify(urls)};`);
}

function principal() {
  if (!existsSync(estatico) || !existsSync(idBuild)) {
    console.error("[sw] No encuentro .next/static ni .next/BUILD_ID: corre `next build` antes.");
    process.exit(1);
  }
  const version = readFileSync(idBuild, "utf8").trim();
  const urls = urlsDePrecache(listar(estatico), estatico);
  const plantilla = readFileSync(join(raiz, "scripts", "sw-plantilla.js"), "utf8");
  const sw = armarSw(plantilla, version, urls);
  writeFileSync(join(raiz, "public", "sw.js"), sw);
  const bytes = urls.reduce((suma, u) => {
    const ruta = join(estatico, decodeURI(u.replace("/_next/static/", "")));
    return suma + (existsSync(ruta) ? statSync(ruta).size : 0);
  }, 0);
  console.log(`[sw] public/sw.js listo — versión ${version}, ${urls.length} archivos (${(bytes / 1048576).toFixed(1)} MB sin comprimir).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principal();
