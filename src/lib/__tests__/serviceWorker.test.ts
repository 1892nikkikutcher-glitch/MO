import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armarSw, urlsDePrecache } from "../../../scripts/generar-sw.mjs";

/** Pruebas del service worker del modo sin conexión (scripts/sw-plantilla.js). Se ejecuta la plantilla real en un
 * entorno simulado (caché, red y eventos falsos), igual que la vería el navegador. */

const ORIGEN = "https://mo.test";
const PRECACHE = ["/_next/static/chunks/a-111.js", "/_next/static/chunks/b-222.js", "/_next/static/css/c-333.css"];

type Manejador = (event: unknown) => void;

function crearCaches() {
  const almacenes = new Map<string, Map<string, Response>>();
  const clave = (k: string | { url: string }) => {
    const raw = typeof k === "string" ? k : k.url;
    return raw.startsWith("/") ? ORIGEN + raw : raw;
  };
  const abrir = (nombre: string) => {
    if (!almacenes.has(nombre)) almacenes.set(nombre, new Map());
    const m = almacenes.get(nombre)!;
    return {
      put: async (k: string | { url: string }, r: Response) => void m.set(clave(k), r),
      match: async (k: string | { url: string }) => m.get(clave(k))?.clone(),
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (k: string | { url: string }) => m.delete(clave(k)),
    };
  };
  return {
    almacenes,
    caches: {
      open: async (n: string) => abrir(n),
      keys: async () => [...almacenes.keys()],
      delete: async (n: string) => almacenes.delete(n),
    },
  };
}

function cargarSw(opciones: { fetch: (req: unknown, init?: unknown) => Promise<Response>; precache?: string[] }) {
  const plantilla = readFileSync(join(__dirname, "../../../scripts/sw-plantilla.js"), "utf8");
  const codigo = armarSw(plantilla, "build-test", opciones.precache ?? PRECACHE);
  const manejadores: Record<string, Manejador> = {};
  const { almacenes, caches } = crearCaches();
  const claim = vi.fn(async () => undefined);
  const skipWaiting = vi.fn();
  const self = {
    location: { origin: ORIGEN },
    addEventListener: (tipo: string, fn: Manejador) => void (manejadores[tipo] = fn),
    clients: { claim },
    skipWaiting,
  };
  const sandbox = {
    self,
    caches,
    fetch: opciones.fetch,
    URL,
    Response,
    Promise,
    setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a),
    clearTimeout: (...a: Parameters<typeof clearTimeout>) => clearTimeout(...a),
    Error,
    Set,
    JSON,
  };
  vm.runInNewContext(codigo, sandbox);
  return { manejadores, almacenes, claim, skipWaiting };
}

function eventoFetch(url: string, extra: Record<string, unknown> = {}) {
  const pendientes: Promise<unknown>[] = [];
  const evento = {
    request: { url, method: "GET", mode: "cors", ...extra },
    respuesta: undefined as Promise<Response> | undefined,
    respondWith(p: Promise<Response>) {
      this.respuesta = p;
    },
    waitUntil(p: Promise<unknown>) {
      pendientes.push(p);
    },
  };
  return { evento, pendientes };
}

const html = (texto: string) => new Response(texto, { status: 200, headers: { "content-type": "text/html" } });

describe("service worker — qué intercepta y qué deja pasar", () => {
  const enRed = vi.fn(async () => new Response("red"));
  beforeEach(() => enRed.mockClear());

  it.each([
    [`${ORIGEN}/api/conecta/estado`],
    [`${ORIGEN}/recibo/abc123`],
    [`${ORIGEN}/conecta/invite/xyz`],
    [`${ORIGEN}/__/auth/handler`],
    [`${ORIGEN}/sw.js`],
    [`${ORIGEN}/?_rsc=abc`],
    ["https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen"],
  ])("no toca %s (va directo a la red)", (url) => {
    const { manejadores } = cargarSw({ fetch: enRed });
    const { evento } = eventoFetch(url);
    manejadores.fetch(evento);
    expect(evento.respuesta).toBeUndefined();
  });

  it("no toca las peticiones que no son GET", () => {
    const { manejadores } = cargarSw({ fetch: enRed });
    const { evento } = eventoFetch(`${ORIGEN}/_next/static/chunks/a-111.js`, { method: "POST" });
    manejadores.fetch(evento);
    expect(evento.respuesta).toBeUndefined();
  });
});

describe("service worker — archivos estáticos (primero caché)", () => {
  it("el segundo pedido sale de la caché aunque la dirección traiga ?dpl= (no vuelve a la red)", async () => {
    const red = vi.fn(async () => new Response("contenido-a"));
    const { manejadores } = cargarSw({ fetch: red });

    const e1 = eventoFetch(`${ORIGEN}/_next/static/chunks/a-111.js`);
    manejadores.fetch(e1.evento);
    expect(await (await e1.evento.respuesta)!.text()).toBe("contenido-a");

    const e2 = eventoFetch(`${ORIGEN}/_next/static/chunks/a-111.js?dpl=dpl_999`);
    manejadores.fetch(e2.evento);
    expect(await (await e2.evento.respuesta)!.text()).toBe("contenido-a");
    expect(red).toHaveBeenCalledTimes(1);
  });

  it("no guarda respuestas con error", async () => {
    const red = vi.fn(async () => new Response("no", { status: 404 }));
    const { manejadores, almacenes } = cargarSw({ fetch: red });
    const e = eventoFetch(`${ORIGEN}/_next/static/chunks/zzz-1.js`);
    manejadores.fetch(e.evento);
    await e.evento.respuesta;
    expect(almacenes.get("mo-estatico")?.size ?? 0).toBe(0);
  });
});

describe("service worker — la pantalla principal", () => {
  afterEach(() => vi.useRealTimers());

  it("con señal siempre entrega la versión de la red y deja una copia para después", async () => {
    const red = vi.fn(async () => html("nueva"));
    const { manejadores, almacenes } = cargarSw({ fetch: red });
    const e = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(e.evento);
    expect(await (await e.evento.respuesta)!.text()).toBe("nueva");
    await Promise.all(e.pendientes);
    expect(await almacenes.get("mo-paginas")!.get(`${ORIGEN}/`)!.text()).toBe("nueva");
  });

  it("sin señal abre la copia guardada, también con parámetros en la dirección", async () => {
    let conectado = true;
    const red = vi.fn(async () => {
      if (!conectado) throw new TypeError("Failed to fetch");
      return html("guardada");
    });
    const { manejadores } = cargarSw({ fetch: red });
    const e1 = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(e1.evento);
    await e1.evento.respuesta;
    await Promise.all(e1.pendientes);

    conectado = false;
    const e2 = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(e2.evento);
    expect(await (await e2.evento.respuesta)!.text()).toBe("guardada");
  });

  it("si la red tarda demasiado usa la copia guardada (señal mala) en vez de dejar la pantalla en blanco", async () => {
    vi.useFakeTimers();
    let lenta = false;
    const red = vi.fn((): Promise<Response> => (lenta ? new Promise(() => undefined) : Promise.resolve(html("guardada"))));
    const { manejadores } = cargarSw({ fetch: red });
    const e1 = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(e1.evento);
    await e1.evento.respuesta;
    await Promise.all(e1.pendientes);

    lenta = true;
    const e2 = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(e2.evento);
    await vi.advanceTimersByTimeAsync(4100);
    expect(await (await e2.evento.respuesta)!.text()).toBe("guardada");
  });

  it("sin señal y sin copia guardada muestra la página de respaldo; otras rutas también", async () => {
    const red = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const { manejadores, almacenes } = cargarSw({ fetch: red });
    // La instalación habría dejado offline.html en la caché de páginas.
    const paginas = await (async () => {
      const m = new Map<string, Response>();
      m.set(`${ORIGEN}/offline.html`, html("respaldo"));
      almacenes.set("mo-paginas", m);
      return m;
    })();
    expect(paginas.size).toBe(1);

    const inicio = eventoFetch(`${ORIGEN}/`, { mode: "navigate" });
    manejadores.fetch(inicio.evento);
    expect(await (await inicio.evento.respuesta)!.text()).toBe("respaldo");

    const otra = eventoFetch(`${ORIGEN}/guias/algo`, { mode: "navigate" });
    manejadores.fetch(otra.evento);
    expect(await (await otra.evento.respuesta)!.text()).toBe("respaldo");
  });

  it("una página que no es la principal nunca se guarda como si lo fuera", async () => {
    const red = vi.fn(async () => html("guias"));
    const { manejadores, almacenes } = cargarSw({ fetch: red });
    const e = eventoFetch(`${ORIGEN}/guias/algo`, { mode: "navigate" });
    manejadores.fetch(e.evento);
    await e.evento.respuesta;
    await Promise.all(e.pendientes);
    expect(almacenes.get("mo-paginas")?.get(`${ORIGEN}/`)).toBeUndefined();
  });
});

describe("service worker — instalación y actualización", () => {
  const redOk = (visto: string[]) =>
    vi.fn(async (req: unknown) => {
      const url = typeof req === "string" ? req : (req as { url: string }).url;
      visto.push(url);
      return new Response("x:" + url);
    });

  it("precarga la página principal, el respaldo y todos los archivos de esta versión", async () => {
    const visto: string[] = [];
    const { manejadores, almacenes } = cargarSw({ fetch: redOk(visto) });
    const e = eventoFetch(`${ORIGEN}/`);
    manejadores.install({ waitUntil: (p: Promise<unknown>) => e.pendientes.push(p) });
    await Promise.all(e.pendientes);
    expect(almacenes.get("mo-paginas")!.size).toBe(2);
    expect([...almacenes.get("mo-estatico")!.keys()].sort()).toEqual(PRECACHE.map((p) => ORIGEN + p).sort());
    expect(visto).toContain("/");
    expect(visto).toContain("/offline.html");
  });

  it("si los archivos secundarios fallan, la instalación igual termina (se bajan después)", async () => {
    const red = vi.fn(async (req: unknown) => {
      const url = typeof req === "string" ? req : (req as { url: string }).url;
      if (url.startsWith("/_next/")) throw new TypeError("Failed to fetch");
      return new Response("ok");
    });
    const { manejadores } = cargarSw({ fetch: red });
    const pendientes: Promise<unknown>[] = [];
    manejadores.install({ waitUntil: (p: Promise<unknown>) => pendientes.push(p) });
    await expect(Promise.all(pendientes)).resolves.toBeDefined();
  });

  it("si no se puede guardar la página principal, la instalación falla (así se reintenta)", async () => {
    const red = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const { manejadores } = cargarSw({ fetch: red });
    const pendientes: Promise<unknown>[] = [];
    manejadores.install({ waitUntil: (p: Promise<unknown>) => pendientes.push(p) });
    await expect(Promise.all(pendientes)).rejects.toThrow();
  });

  it("no vuelve a descargar lo que ya está guardado de una versión anterior", async () => {
    const visto: string[] = [];
    const { manejadores, almacenes } = cargarSw({ fetch: redOk(visto) });
    almacenes.set("mo-estatico", new Map([[ORIGEN + PRECACHE[0], new Response("viejo")]]));
    const pendientes: Promise<unknown>[] = [];
    manejadores.install({ waitUntil: (p: Promise<unknown>) => pendientes.push(p) });
    await Promise.all(pendientes);
    expect(visto).not.toContain(PRECACHE[0]);
    expect(visto).toContain(PRECACHE[1]);
  });

  it("al activar quita los archivos de versiones viejas, conserva los vigentes y toma el control", async () => {
    const { manejadores, almacenes, claim } = cargarSw({ fetch: redOk([]) });
    almacenes.set(
      "mo-estatico",
      new Map([
        [ORIGEN + PRECACHE[0], new Response("vigente")],
        [ORIGEN + "/_next/static/chunks/viejo-000.js", new Response("viejo")],
      ])
    );
    const pendientes: Promise<unknown>[] = [];
    manejadores.activate({ waitUntil: (p: Promise<unknown>) => pendientes.push(p) });
    await Promise.all(pendientes);
    expect([...almacenes.get("mo-estatico")!.keys()]).toEqual([ORIGEN + PRECACHE[0]]);
    expect(claim).toHaveBeenCalled();
  });

  it("solo se activa una versión nueva cuando la persona lo pide (SKIP_WAITING)", () => {
    const { manejadores, skipWaiting } = cargarSw({ fetch: redOk([]) });
    manejadores.install({ waitUntil: () => undefined });
    expect(skipWaiting).not.toHaveBeenCalled();
    manejadores.message({ data: { type: "SKIP_WAITING" } });
    expect(skipWaiting).toHaveBeenCalledTimes(1);
  });
});

describe("generar-sw", () => {
  it("lista solo lo que el navegador necesita, con la ruta pública y escapando caracteres especiales", () => {
    const base = join("C:", "proy", ".next", "static");
    const archivos = [
      join(base, "chunks", "app", "(publico)", "guias", "[slug]", "page-abc.js"),
      join(base, "chunks", "main-1.js.map"),
      join(base, "css", "x.css"),
      join(base, "media", "f.woff2"),
      join(base, "development", "_buildManifest.js"),
      join(base, "chunks", "README"),
    ];
    expect(urlsDePrecache(archivos, base)).toEqual([
      "/_next/static/chunks/app/(publico)/guias/%5Bslug%5D/page-abc.js",
      "/_next/static/css/x.css",
      "/_next/static/media/f.woff2",
    ]);
  });

  it("sustituye la versión y la lista en la plantilla real", () => {
    const plantilla = readFileSync(join(__dirname, "../../../scripts/sw-plantilla.js"), "utf8");
    const sw = armarSw(plantilla, "abc123", ["/_next/static/a.js"]);
    expect(sw).toContain('const VERSION = "abc123";');
    expect(sw).toContain('const PRECACHE = ["/_next/static/a.js"];');
    expect(sw).not.toContain("__VERSION__");
    expect(sw).not.toContain("__PRECACHE__");
  });
});
