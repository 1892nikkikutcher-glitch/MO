/* MO · service worker del modo sin conexión.
 *
 * Esta es la PLANTILLA: `scripts/generar-sw.mjs` (corre después de `next build`) la copia a `public/sw.js`
 * sustituyendo las líneas de VERSION y PRECACHE (abajo) con el id del build y la lista de archivos que Next
 * acaba de generar. No se edita `public/sw.js` a mano (está en .gitignore).
 *
 * Reglas de oro, pensadas para que un error aquí nunca deje a un consultorio sin poder trabajar:
 *  1. La página principal ("/") siempre se pide primero a internet. Solo si no hay señal (o tarda más de
 *     TIEMPO_RED_MS) se usa la guardada. Con conexión, nunca se queda con una versión vieja.
 *  2. Solo los archivos de /_next/static/ (con huella en el nombre, inmutables) salen primero de la caché.
 *  3. Nunca se tocan /api/, las ligas con token (/recibo/, /conecta/invite/), los POST ni lo de otros
 *     orígenes (Firebase, Google...): eso siempre va directo a la red.
 *  4. Una versión nueva NO se activa sola: espera a que la persona toque "Actualizar" (mensaje SKIP_WAITING),
 *     para no cambiar la aplicación a media consulta.
 */

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;

const CACHE_ESTATICO = "mo-estatico"; // /_next/static/*: se comparte entre versiones (los nombres llevan huella)
const CACHE_PAGINAS = "mo-paginas"; // "/" y /offline.html
const CACHE_RECURSOS = "mo-recursos"; // íconos, imágenes, manifest
const PAGINAS_CRITICAS = ["/", "/offline.html"];
const RECURSOS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
const TIEMPO_RED_MS = 4000;
const TANDA = 6; // descargas simultáneas al precargar, para no saturar un celular con mala señal

const RUTAS_SIEMPRE_RED = ["/api/", "/recibo/", "/conecta/invite/", "/__/"];

/** Clave de caché sin query ni hash: Vercel puede agregar ?dpl=... a los archivos estáticos, y como el
 * nombre ya lleva huella, ignorar la query es seguro. */
function claveSinQuery(urlString) {
  const u = new URL(urlString, self.location.origin);
  return u.origin + u.pathname;
}

function esSiempreRed(pathname) {
  return pathname === "/sw.js" || RUTAS_SIEMPRE_RED.some((p) => pathname.startsWith(p));
}

async function pedirOk(url, opciones) {
  const resp = await fetch(url, opciones);
  if (!resp || !resp.ok) throw new Error("Respuesta no válida para " + url);
  return resp;
}

async function precachear() {
  const paginas = await caches.open(CACHE_PAGINAS);
  // Lo crítico: si no se puede guardar la página principal, esta instalación falla y se reintenta luego.
  for (const ruta of PAGINAS_CRITICAS) {
    await paginas.put(ruta, await pedirOk(ruta, { cache: "reload" }));
  }

  const estatico = await caches.open(CACHE_ESTATICO);
  const recursos = await caches.open(CACHE_RECURSOS);
  const pendientes = [];
  for (const url of PRECACHE) {
    if (!(await estatico.match(claveSinQuery(url)))) pendientes.push({ url, cache: estatico });
  }
  for (const url of RECURSOS) pendientes.push({ url, cache: recursos });

  // Lo demás es "lo mejor posible": lo que falle se descarga después, la primera vez que se use con señal.
  for (let i = 0; i < pendientes.length; i += TANDA) {
    await Promise.allSettled(
      pendientes.slice(i, i + TANDA).map(async ({ url, cache }) => {
        const resp = await pedirOk(url);
        await cache.put(claveSinQuery(url), resp);
      })
    );
  }
}

async function limpiarViejo() {
  // Solo se quitan los archivos estáticos que ya no pertenecen a esta versión (se llega aquí únicamente
  // cuando la persona aceptó actualizar o cerró todas las pestañas, así que nadie los está usando).
  const vigentes = new Set(PRECACHE.map(claveSinQuery));
  const estatico = await caches.open(CACHE_ESTATICO);
  for (const req of await estatico.keys()) {
    if (!vigentes.has(req.url)) await estatico.delete(req);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precachear());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await limpiarViejo();
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  // La app lo pide si falta lo guardado con este service worker ya activo: al apagar y volver a encender el modo sin
  // recargar (el navegador revive el anterior y no repite la instalación), o si el teléfono borró la caché.
  if (data.type === "PRECACHEAR") event.waitUntil(precachear().catch(() => undefined));
  if (data.type === "VERSION" && event.source) event.source.postMessage({ type: "VERSION", version: VERSION });
});

async function primeroCache(request) {
  const cache = await caches.open(CACHE_ESTATICO);
  const clave = claveSinQuery(request.url);
  const guardado = await cache.match(clave);
  if (guardado) return guardado;
  const resp = await fetch(request);
  if (resp && resp.ok) await cache.put(clave, resp.clone());
  return resp;
}

async function sirviendoYRefrescando(request, event) {
  const cache = await caches.open(CACHE_RECURSOS);
  const clave = claveSinQuery(request.url);
  const guardado = await cache.match(clave);
  const red = fetch(request)
    .then(async (resp) => {
      if (resp && resp.ok) await cache.put(clave, resp.clone());
      return resp;
    })
    .catch(() => null);
  if (guardado) {
    event.waitUntil(red);
    return guardado;
  }
  return (await red) || Response.error();
}

function conTiempo(promesa, ms) {
  return new Promise((resolve, reject) => {
    const reloj = setTimeout(() => reject(new Error("tiempo agotado")), ms);
    promesa.then(
      (v) => {
        clearTimeout(reloj);
        resolve(v);
      },
      (e) => {
        clearTimeout(reloj);
        reject(e);
      }
    );
  });
}

async function navegar(request, event) {
  const esInicio = new URL(request.url).pathname === "/";
  const paginas = await caches.open(CACHE_PAGINAS);
  const intento = fetch(request);
  try {
    const resp = await conTiempo(intento, TIEMPO_RED_MS);
    if (esInicio && resp && resp.ok) event.waitUntil(paginas.put("/", resp.clone()));
    return resp;
  } catch (e) {
    // Sin señal (o muy lenta): se usa lo guardado. Si la red alcanza a responder después, se refresca la copia.
    if (esInicio) {
      event.waitUntil(
        intento.then((resp) => (resp && resp.ok ? paginas.put("/", resp.clone()) : undefined)).catch(() => undefined)
      );
      const guardada = await paginas.match("/");
      if (guardada) return guardada;
    }
    return (await paginas.match("/offline.html")) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (esSiempreRed(url.pathname)) return;
  if (url.searchParams.has("_rsc")) return; // datos de navegación interna de Next: siempre frescos

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(primeroCache(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(navegar(request, event));
    return;
  }
  if (/\.(png|webp|svg|ico|jpe?g|woff2?)$/i.test(url.pathname) || url.pathname === "/manifest.webmanifest") {
    event.respondWith(sirviendoYRefrescando(request, event));
  }
});
