import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  anotarPendientesDeEnvio,
  estaPendienteDeEnvio,
  idsSinConfirmar,
  PLAZO_PARA_MARCAR_MS,
  suscribirPendientesDeEnvio,
} from "@/lib/pendientesDeEnvio";

describe("pendientesDeEnvio", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    anotarPendientesDeEnvio("pago", "paciente", []);
    anotarPendientesDeEnvio("pago", "reporte", []);
    anotarPendientesDeEnvio("cita", "citas", []);
    vi.useRealTimers();
  });

  it("no marca lo que el servidor confirma enseguida (sin parpadeo con internet)", () => {
    const oyente = vi.fn();
    const soltar = suscribirPendientesDeEnvio(oyente);
    anotarPendientesDeEnvio("cita", "citas", ["c1"]);
    vi.advanceTimersByTime(PLAZO_PARA_MARCAR_MS - 1);
    anotarPendientesDeEnvio("cita", "citas", []);
    vi.advanceTimersByTime(PLAZO_PARA_MARCAR_MS);
    expect(estaPendienteDeEnvio("cita", "c1")).toBe(false);
    expect(oyente).not.toHaveBeenCalled();
    soltar();
  });

  it("marca lo que sigue sin enviar y quita la marca al confirmarse", () => {
    const oyente = vi.fn();
    const soltar = suscribirPendientesDeEnvio(oyente);
    anotarPendientesDeEnvio("cita", "citas", ["c1"]);
    vi.advanceTimersByTime(PLAZO_PARA_MARCAR_MS);
    expect(estaPendienteDeEnvio("cita", "c1")).toBe(true);
    anotarPendientesDeEnvio("cita", "citas", []);
    expect(estaPendienteDeEnvio("cita", "c1")).toBe(false);
    expect(oyente).toHaveBeenCalledTimes(2);
    soltar();
  });

  it("no confunde un pago con una cita del mismo id", () => {
    anotarPendientesDeEnvio("pago", "paciente", ["x"]);
    vi.advanceTimersByTime(PLAZO_PARA_MARCAR_MS);
    expect(estaPendienteDeEnvio("pago", "x")).toBe(true);
    expect(estaPendienteDeEnvio("cita", "x")).toBe(false);
  });

  it("un pago sigue marcado mientras cualquiera de sus dos colecciones lo reporte", () => {
    anotarPendientesDeEnvio("pago", "paciente", ["p1"]);
    anotarPendientesDeEnvio("pago", "reporte", ["p1"]);
    vi.advanceTimersByTime(PLAZO_PARA_MARCAR_MS);
    anotarPendientesDeEnvio("pago", "paciente", []);
    expect(estaPendienteDeEnvio("pago", "p1")).toBe(true);
    anotarPendientesDeEnvio("pago", "reporte", []);
    expect(estaPendienteDeEnvio("pago", "p1")).toBe(false);
  });

  it("toma de la foto de Firestore solo lo que no está confirmado", () => {
    expect(
      idsSinConfirmar([
        { id: "a", metadata: { hasPendingWrites: true } },
        { id: "b", metadata: { hasPendingWrites: false } },
      ])
    ).toEqual(["a"]);
  });
});
