import { describe, expect, it } from "vitest";
import {
  LIMITE_FORMATOS_PERSONALIZADOS,
  VARIABLES_FORMATO_PERSONALIZADO,
  conFormatoActualizado,
  formatoPersonalizadoNuevo,
  limpiarFormatosPersonalizados,
  marcadoresDesconocidos,
  renderPlantilla,
} from "../formatosWhatsapp";

const claves = VARIABLES_FORMATO_PERSONALIZADO.map((v) => v.clave);

describe("formatoPersonalizadoNuevo", () => {
  it("trae un texto de arranque con los marcadores correctos y un id distinto cada vez", () => {
    const a = formatoPersonalizadoNuevo();
    const b = formatoPersonalizadoNuevo();
    expect(a.id).not.toBe(b.id);
    expect(a.texto).toContain("{{paciente}}");
    expect(marcadoresDesconocidos(a.texto, claves)).toEqual([]);
  });
});

describe("limpiarFormatosPersonalizados", () => {
  it("quita los que no tienen texto, recorta el nombre y pone uno si falta", () => {
    const r = limpiarFormatosPersonalizados([
      { id: "a", nombre: "  Indicaciones  ", texto: "Hola" },
      { id: "b", nombre: "Vacío", texto: "   " },
      { id: "c", nombre: "   ", texto: "Texto" },
    ]);
    expect(r).toEqual([
      { id: "a", nombre: "Indicaciones", texto: "Hola" },
      { id: "c", nombre: "Formato sin nombre", texto: "Texto" },
    ]);
  });

  it("acepta que todavía no haya ninguno y respeta el límite", () => {
    expect(limpiarFormatosPersonalizados(undefined)).toEqual([]);
    const muchos = Array.from({ length: LIMITE_FORMATOS_PERSONALIZADOS + 5 }, (_, i) => ({ id: `f${i}`, nombre: `F${i}`, texto: "x" }));
    expect(limpiarFormatosPersonalizados(muchos)).toHaveLength(LIMITE_FORMATOS_PERSONALIZADOS);
  });
});

describe("conFormatoActualizado", () => {
  it("cambia solo el formato con ese id y agrega el que no existe", () => {
    const lista = [
      { id: "a", nombre: "A", texto: "1" },
      { id: "b", nombre: "B", texto: "2" },
    ];
    expect(conFormatoActualizado(lista, { id: "b", nombre: "B2", texto: "22" })).toEqual([lista[0], { id: "b", nombre: "B2", texto: "22" }]);
    expect(conFormatoActualizado(lista, { id: "c", nombre: "C", texto: "3" })).toHaveLength(3);
    expect(conFormatoActualizado(undefined, { id: "c", nombre: "C", texto: "3" })).toEqual([{ id: "c", nombre: "C", texto: "3" }]);
  });
});

describe("marcadoresDesconocidos", () => {
  it("avisa de erratas y de espacios de más, que tampoco se rellenan", () => {
    expect(marcadoresDesconocidos("Hola {{pacient}}, {{clinica}} y {{ medico }}", claves)).toEqual(["pacient", " medico "]);
  });

  it("no repite el mismo marcador y no marca los conocidos", () => {
    expect(marcadoresDesconocidos("{{x}} {{x}} {{paciente}} {{fecha}}", claves)).toEqual(["x"]);
  });
});

describe("el mensaje que llega al paciente", () => {
  it("se rellena con los datos del expediente", () => {
    const texto = renderPlantilla("Hola {{paciente}}, de {{clinica}}. Te atiende {{medico}} — {{fecha}}.", {
      clinica: "Sonríe X Todos",
      paciente: "Ana López",
      medico: "Dra. Ruiz",
      fecha: "7 de diciembre de 2026",
    });
    expect(texto).toBe("Hola Ana López, de Sonríe X Todos. Te atiende Dra. Ruiz — 7 de diciembre de 2026.");
  });
});
