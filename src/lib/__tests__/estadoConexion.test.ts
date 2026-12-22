import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  crearEstadoConexion,
  faseDelAviso,
  FALLOS_PARA_DESCONECTAR,
  horaLocal,
  INTERVALO_LATIDO_EN_LINEA_MS,
  INTERVALO_LATIDO_SIN_CONEXION_MS,
  INTERVALO_PENDIENTES_MS,
  REINTENTO_TRAS_FALLO_MS,
  textoHace,
  textoSinConexion,
  type EstadoConexion,
} from "../estadoConexion";

function armar(opciones: { navegadorEnLinea?: boolean; ultima?: number | null; internet?: boolean } = {}) {
  let hayInternet = opciones.internet ?? true;
  let hayPendientes = false;
  let reloj = 1_000_000;
  const guardadas: number[] = [];
  const ping = vi.fn(async () => hayInternet);
  const probarPendientes = vi.fn(async () => hayPendientes);
  const fabrica = crearEstadoConexion({
    ping,
    probarPendientes,
    ahora: () => reloj,
    navegadorEnLinea: opciones.navegadorEnLinea ?? true,
    leerUltimaConexion: () => opciones.ultima ?? null,
    guardarUltimaConexion: (ms) => guardadas.push(ms),
  });
  const avisos = vi.fn();
  const baja = fabrica.subscribe(avisos);
  return {
    fabrica,
    ping,
    probarPendientes,
    avisos,
    baja,
    guardadas,
    ponerInternet: (v: boolean) => (hayInternet = v),
    ponerPendientes: (v: boolean) => (hayPendientes = v),
    avanzarReloj: (ms: number) => (reloj += ms),
    estado: (): EstadoConexion => fabrica.getSnapshot(),
  };
}

/** Deja correr los temporizadores y las promesas ya resueltas. */
async function pasar(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

describe("estado de conexión", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("arranca en línea, hace un latido de inmediato y guarda la hora de la última conexión", async () => {
    const t = armar();
    await pasar(0);
    expect(t.ping).toHaveBeenCalledTimes(1);
    expect(t.estado().enLinea).toBe(true);
    expect(t.guardadas).toEqual([1_000_000]);
    t.baja();
  });

  it("un solo latido fallido NO declara sin conexión (señal débil), dos seguidos sí", async () => {
    const t = armar();
    await pasar(0);
    t.ponerInternet(false);
    await pasar(INTERVALO_LATIDO_EN_LINEA_MS); // 1.er fallo
    expect(t.estado().enLinea).toBe(true);
    await pasar(REINTENTO_TRAS_FALLO_MS); // 2.º fallo
    expect(t.estado().enLinea).toBe(false);
    expect(FALLOS_PARA_DESCONECTAR).toBe(2);
    t.baja();
  });

  it("un fallo suelto seguido de un acierto no cambia nada", async () => {
    const t = armar();
    await pasar(0);
    t.ponerInternet(false);
    await pasar(INTERVALO_LATIDO_EN_LINEA_MS);
    t.ponerInternet(true);
    await pasar(REINTENTO_TRAS_FALLO_MS);
    expect(t.estado().enLinea).toBe(true);
    // y el contador de fallos se reinició: otro fallo suelto tampoco desconecta
    t.ponerInternet(false);
    await pasar(INTERVALO_LATIDO_EN_LINEA_MS);
    expect(t.estado().enLinea).toBe(true);
    t.baja();
  });

  it("al caer recuerda la última conexión y al volver marca la reconexión", async () => {
    const t = armar();
    await pasar(0);
    t.ponerInternet(false);
    t.avanzarReloj(60_000);
    await pasar(INTERVALO_LATIDO_EN_LINEA_MS + REINTENTO_TRAS_FALLO_MS);
    expect(t.estado()).toMatchObject({ enLinea: false, ultimaConexion: 1_000_000 });
    expect(t.estado().desde).toBe(1_060_000);
    t.ponerInternet(true);
    t.avanzarReloj(120_000);
    await pasar(INTERVALO_LATIDO_SIN_CONEXION_MS);
    expect(t.estado()).toMatchObject({ enLinea: true, desde: null, reconectadoEn: 1_180_000 });
    t.baja();
  });

  it("si el navegador avisa `offline` se cree de inmediato, sin esperar dos latidos", async () => {
    const t = armar();
    await pasar(0);
    t.fabrica.alDesconectarseElNavegador();
    expect(t.estado().enLinea).toBe(false);
    t.baja();
  });

  it("si el navegador avisa `offline` mientras volaba un latido exitoso, esa respuesta vieja se descarta", async () => {
    let soltar: (v: boolean) => void = () => {};
    let llamadas = 0;
    const fabrica = crearEstadoConexion({
      ping: () => (++llamadas === 1 ? new Promise<boolean>((r) => (soltar = r)) : Promise.resolve(false)),
      probarPendientes: async () => false,
      ahora: () => 5,
      navegadorEnLinea: true,
      leerUltimaConexion: () => null,
      guardarUltimaConexion: () => {},
    });
    fabrica.subscribe(() => {});
    fabrica.alDesconectarseElNavegador();
    soltar(true); // respuesta vieja del primer latido
    await pasar(0);
    expect(fabrica.getSnapshot().enLinea).toBe(false);
  });

  it("arrancar sin red en el dispositivo empieza sin conexión y muestra la última conexión de la sesión anterior", async () => {
    const t = armar({ navegadorEnLinea: false, ultima: 900_000, internet: false });
    expect(t.estado()).toMatchObject({ enLinea: false, ultimaConexion: 900_000, desde: 1_000_000 });
    await pasar(0);
    expect(t.estado().enLinea).toBe(false);
    t.baja();
  });

  it("con el navegador sin red pero el latido llegando (red rara), se recupera sola", async () => {
    const t = armar({ navegadorEnLinea: false });
    await pasar(0);
    expect(t.estado().enLinea).toBe(true);
    t.baja();
  });

  it("sondea cambios pendientes cada 2 s y avisa solo cuando cambia", async () => {
    const t = armar();
    await pasar(0);
    expect(t.estado().hayPendientes).toBe(false);
    const avisosAntes = t.avisos.mock.calls.length;
    await pasar(INTERVALO_PENDIENTES_MS * 3);
    expect(t.avisos.mock.calls.length).toBe(avisosAntes); // sin cambios, nadie se entera
    t.ponerPendientes(true);
    await pasar(INTERVALO_PENDIENTES_MS);
    expect(t.estado().hayPendientes).toBe(true);
    t.ponerPendientes(false);
    await pasar(INTERVALO_PENDIENTES_MS);
    expect(t.estado().hayPendientes).toBe(false);
    t.baja();
  });

  it("al darse de baja el último oyente se detienen los latidos", async () => {
    const t = armar();
    await pasar(0);
    t.baja();
    const llamadas = t.ping.mock.calls.length;
    const sondeos = t.probarPendientes.mock.calls.length;
    await pasar(INTERVALO_LATIDO_EN_LINEA_MS * 4);
    expect(t.ping.mock.calls.length).toBe(llamadas);
    expect(t.probarPendientes.mock.calls.length).toBe(sondeos);
  });

  it("`revisarAhora` (volvió la pestaña o el evento online) lanza un latido sin esperar", async () => {
    const t = armar();
    await pasar(0);
    const antes = t.ping.mock.calls.length;
    t.fabrica.revisarAhora();
    await pasar(0);
    expect(t.ping.mock.calls.length).toBe(antes + 1);
    t.baja();
  });
});

describe("textos del aviso", () => {
  const base: EstadoConexion = { enLinea: false, desde: 2_000_000, ultimaConexion: 1_000_000, hayPendientes: false, reconectadoEn: null };

  it("textoHace", () => {
    expect(textoHace(1000, 1000 + 30_000)).toBe("hace unos segundos");
    expect(textoHace(0, 5 * 60_000)).toBe("hace 5 min");
    expect(textoHace(0, 3 * 3600_000)).toBe("hace 3 h");
    expect(textoHace(0, 24 * 3600_000)).toBe("hace 1 día");
    expect(textoHace(0, 49 * 3600_000)).toBe("hace 2 días");
    expect(textoHace(5000, 1000)).toBe("hace unos segundos"); // reloj hacia atrás: nunca negativo
  });

  it("horaLocal da HH:MM con ceros", () => {
    expect(horaLocal(new Date(2026, 11, 19, 9, 5).getTime())).toBe("09:05");
  });

  it("fases del aviso", () => {
    expect(faseDelAviso({ enLinea: false, hayPendientes: false })).toBe("sin-conexion");
    expect(faseDelAviso({ enLinea: false, hayPendientes: true })).toBe("sin-conexion");
    expect(faseDelAviso({ enLinea: true, hayPendientes: true })).toBe("sincronizando");
    expect(faseDelAviso({ enLinea: true, hayPendientes: false })).toBeNull();
  });

  it("sin conexión sin cambios pendientes: dice qué sigue funcionando y qué no", () => {
    const t = textoSinConexion(base, 1_000_000 + 12 * 60_000);
    expect(t.titulo).toContain("hace 12 min");
    expect(t.detalle).toContain("registrar pagos, citas y notas");
    expect(t.detalle).toContain("devoluciones y las fotos quedan como pendientes");
    expect(t.detalle).not.toContain("No cierres sesión");
  });

  it("sin conexión CON cambios pendientes: avisa que están solo en este dispositivo y que no cierre sesión", () => {
    const t = textoSinConexion({ ...base, hayPendientes: true }, 3_000_000);
    expect(t.detalle).toContain("solo en este dispositivo");
    expect(t.detalle).toContain("No cierres sesión");
  });

  it("sin ninguna referencia de hora, no inventa una", () => {
    const t = textoSinConexion({ ...base, desde: null, ultimaConexion: null }, 5);
    expect(t.titulo).toBe("Sin conexión.");
  });
});
