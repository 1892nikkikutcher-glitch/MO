import { afterEach, describe, expect, it, vi } from "vitest";
import { escribirSinColgarse } from "../escrituraSinEsperar";

const nunca = () => new Promise<void>(() => {});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("escribirSinColgarse", () => {
  it("sin conexión regresa al instante, aunque el servidor nunca responda", async () => {
    await expect(escribirSinColgarse(nunca(), false)).resolves.toMatchObject({ enCola: true });
  });

  it("con conexión, una respuesta a tiempo cuenta como confirmada", async () => {
    await expect(escribirSinColgarse(Promise.resolve(), true)).resolves.toMatchObject({ enCola: false });
  });

  it("con señal débil deja de esperar al cumplirse el plazo", async () => {
    vi.useFakeTimers();
    const r = escribirSinColgarse(nunca(), true, 8000);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(r).resolves.toMatchObject({ enCola: true });
  });

  it("un rechazo dentro del plazo sale como error", async () => {
    await expect(escribirSinColgarse(Promise.reject(new Error("sin permiso")), true)).rejects.toThrow("sin permiso");
  });

  it("un rechazo posterior queda en la consola y en la confirmación, sin romper nada", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    let rechazar!: (e: Error) => void;
    const r = await escribirSinColgarse(new Promise<void>((_, no) => (rechazar = no)), false);
    rechazar(new Error("rechazada"));
    await expect(r.confirmacion).rejects.toThrow("rechazada");
    expect(consola).toHaveBeenCalled();
  });

  it("la confirmación avisa cuando por fin llega", async () => {
    let resolver!: () => void;
    const r = await escribirSinColgarse(new Promise<void>((si) => (resolver = si)), false);
    const alConfirmar = vi.fn();
    const espera = r.confirmacion.then(alConfirmar);
    expect(alConfirmar).not.toHaveBeenCalled();
    resolver();
    await espera;
    expect(alConfirmar).toHaveBeenCalled();
  });
});
