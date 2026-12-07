import { describe, expect, it } from "vitest";
import {
  conDetallesDocumento,
  descripcionDeDocumento,
  detallesDocumentoParaGuardar,
  documentosFirmadosPorClave,
  ETIQUETA_DOCUMENTO_FIRMADO,
  etiquetaDocumento,
  nombreCompartidoDeDocumento,
  TIPOS_DOCUMENTO,
} from "../documentosPaciente";

describe("documentos del paciente", () => {
  it("solo guarda un tipo conocido y una nota limpia", () => {
    expect(detallesDocumentoParaGuardar({ tipo: "Resumen médico", nota: "  Alta   hospitalaria " })).toEqual({
      tipo: "Resumen médico",
      nota: "Alta hospitalaria",
    });
    expect(detallesDocumentoParaGuardar({ tipo: "Inventado", nota: "   " })).toEqual({});
  });

  it("la nota se corta a 300 caracteres", () => {
    expect(detallesDocumentoParaGuardar({ nota: "a".repeat(400) }).nota).toHaveLength(300);
  });

  it("cambiar los detalles reemplaza los anteriores y no toca el resto de la foto", () => {
    const foto = { id: "a", tipo: "Otro", nota: "vieja" };
    expect(conDetallesDocumento(foto, { tipo: "Estudio de laboratorio" })).toEqual({ id: "a", tipo: "Estudio de laboratorio" });
    expect(conDetallesDocumento(foto, {})).toEqual({ id: "a" });
  });

  it("etiqueta y descripción", () => {
    expect(etiquetaDocumento({ tipo: TIPOS_DOCUMENTO[0] })).toBe("Estudio de laboratorio");
    expect(etiquetaDocumento({})).toBe("Documento");
    expect(descripcionDeDocumento({ tipo: "Otro", nota: "Carta" })).toBe("Otro — Carta");
    expect(descripcionDeDocumento({})).toBeUndefined();
  });

  it("cada papel firmable tiene su propio tipo, sin repetirse, y se puede guardar", () => {
    const etiquetas = Object.values(ETIQUETA_DOCUMENTO_FIRMADO);
    expect(new Set(etiquetas).size).toBe(etiquetas.length);
    for (const etiqueta of etiquetas) {
      expect(TIPOS_DOCUMENTO).toContain(etiqueta);
      expect(detallesDocumentoParaGuardar({ tipo: etiqueta })).toEqual({ tipo: etiqueta });
    }
    // El genérico de antes se conserva para las fotos ya subidas.
    expect(TIPOS_DOCUMENTO).toContain("Consentimiento firmado");
  });

  it("detecta qué papeles ya tienen su foto firmada y toma la más reciente", () => {
    const r = documentosFirmadosPorClave([
      { tipo: "Consentimiento de ortodoncia firmado", fecha: "2026-10-01T10:00:00Z" },
      { tipo: "Consentimiento de ortodoncia firmado", fecha: "2026-11-05T10:00:00Z" },
      { tipo: "Aviso de privacidad firmado", fecha: "2026-09-01T08:00:00Z" },
      { tipo: "Estudio de laboratorio", fecha: "2026-12-01T08:00:00Z" },
      { tipo: "Consentimiento firmado", fecha: "2026-12-02T08:00:00Z" },
      { fecha: "2026-12-03T08:00:00Z" },
    ]);
    expect(r).toEqual({ consentimientoOrtodoncia: "2026-11-05", avisoPrivacidad: "2026-09-01" });
    expect(documentosFirmadosPorClave([])).toEqual({});
  });

  it("nombre del archivo compartido", () => {
    expect(nombreCompartidoDeDocumento({ tipo: "Receta o indicaciones", fecha: "2026-10-20T10:00:00Z" })).toBe(
      "Documento Receta o indicaciones (2026-10-20).jpg"
    );
    expect(nombreCompartidoDeDocumento({ fecha: "2026-10-20T10:00:00Z" })).toBe("Documento (2026-10-20).jpg");
  });
});
