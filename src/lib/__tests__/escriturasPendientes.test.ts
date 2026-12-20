import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("probarEscriturasPendientes", () => {
  let esperas: Array<() => void>;
  let llamadasEspera: number;
  let rechazar: boolean;

  // Los temporizadores falsos se activan DESPUÉS del import dinámico: con ellos puestos, cargar el módulo a veces se cuelga.
  beforeEach(async () => {
    vi.resetModules();
    esperas = [];
    llamadasEspera = 0;
    rechazar = false;
    vi.doMock("firebase/firestore", () => ({
      waitForPendingWrites: () => {
        llamadasEspera++;
        if (rechazar) return Promise.reject(new Error("terminated"));
        return new Promise<void>((r) => esperas.push(r));
      },
    }));
    vi.doMock("@/lib/firebase", () => ({ db: {} }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("firebase/firestore");
    vi.doUnmock("@/lib/firebase");
  });

  it("sin pendientes (waitForPendingWrites resuelve al instante) responde false", async () => {
    const { probarEscriturasPendientes } = await import("../escriturasPendientes");
    const p = probarEscriturasPendientes();
    esperas[0]();
    await expect(p).resolves.toBe(false);
  });

  it("con pendientes (no resuelve en el plazo) responde true, y no abre otro sondeo mientras el anterior sigue vivo", async () => {
    const { probarEscriturasPendientes } = await import("../escriturasPendientes");
    vi.useFakeTimers();
    const p1 = probarEscriturasPendientes(1200);
    await vi.advanceTimersByTimeAsync(1200);
    await expect(p1).resolves.toBe(true);
    await expect(probarEscriturasPendientes()).resolves.toBe(true);
    await expect(probarEscriturasPendientes()).resolves.toBe(true);
    expect(llamadasEspera).toBe(1);
    // Llegan las escrituras: el siguiente sondeo ya es nuevo y responde false
    esperas[0]();
    await vi.advanceTimersByTimeAsync(0);
    const p2 = probarEscriturasPendientes();
    esperas[1]();
    await expect(p2).resolves.toBe(false);
    expect(llamadasEspera).toBe(2);
  });

  it("si Firestore falla (sesión cerrada), se trata como sin pendientes", async () => {
    rechazar = true;
    const { probarEscriturasPendientes } = await import("../escriturasPendientes");
    await expect(probarEscriturasPendientes()).resolves.toBe(false);
  });
});
