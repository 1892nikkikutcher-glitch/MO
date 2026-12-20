import { describe, expect, it } from "vitest";
import { calcularDesfaseDeReloj, relojDesfasado, textoDuracion, UMBRAL_DESFASE_MS } from "../relojDelServidor";

const SERVIDOR = "Fri, 18 Dec 2026 16:00:00 GMT";
const T = Date.parse(SERVIDOR);

describe("calcularDesfaseDeReloj", () => {
  it("un dispositivo con la hora bien da casi cero", () => {
    expect(Math.abs(calcularDesfaseDeReloj(T - 200, T + 200, SERVIDOR) ?? 99999)).toBeLessThan(1000);
  });
  it("adelantado es positivo", () => {
    expect(calcularDesfaseDeReloj(T + 600_000, T + 600_200, SERVIDOR)).toBeGreaterThan(590_000);
  });
  it("atrasado es negativo", () => {
    expect(calcularDesfaseDeReloj(T - 3_600_000, T - 3_599_800, SERVIDOR)).toBeLessThan(-3_500_000);
  });
  it("sin encabezado o con uno inválido no se puede medir", () => {
    expect(calcularDesfaseDeReloj(T, T + 100, null)).toBeNull();
    expect(calcularDesfaseDeReloj(T, T + 100, "ayer")).toBeNull();
  });
  it("un viaje lento no se confunde con desfase: se usa la mitad del viaje", () => {
    // El dispositivo salió 4 s antes y volvió 4 s después de la hora del servidor.
    expect(Math.abs(calcularDesfaseDeReloj(T - 4000, T + 4000, SERVIDOR) ?? 99999)).toBeLessThan(1000);
  });
});

describe("relojDesfasado", () => {
  it("solo avisa pasado el umbral, en cualquier sentido", () => {
    expect(relojDesfasado(null)).toBe(false);
    expect(relojDesfasado(UMBRAL_DESFASE_MS - 1)).toBe(false);
    expect(relojDesfasado(UMBRAL_DESFASE_MS)).toBe(true);
    expect(relojDesfasado(-UMBRAL_DESFASE_MS)).toBe(true);
  });
});

describe("textoDuracion", () => {
  it("lo dice en lenguaje de recepción", () => {
    expect(textoDuracion(60_000)).toBe("1 minuto");
    expect(textoDuracion(-5 * 60_000)).toBe("5 minutos");
    expect(textoDuracion(130 * 60_000)).toBe("2 h 10 min");
    expect(textoDuracion(3 * 3_600_000)).toBe("3 h");
    expect(textoDuracion(2 * 86_400_000)).toBe("2 días");
  });
});
