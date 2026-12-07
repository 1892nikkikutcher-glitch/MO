/** Fotografías de documentos del paciente (estudios de laboratorio, recetas de otro médico, referencias, consentimientos
 * firmados...). Cada una lleva un tipo y una nota breve, igual que las radiografías. Lógica pura, sin Firestore ni
 * pantalla. */

import { limpiarNotaRadiografia } from "./radiografias";

/** Los papeles que se imprimen desde Documentos y se firman a mano (NOM-004: el consentimiento firmado debe quedar en el
 * expediente). La clave es la misma que usa el Flujo de formatos (`FormatoFlujo.documento`); el valor es el tipo con el
 * que se guarda la foto del papel ya firmado. Así MO sabe qué documento es y lo marca solo como realizado. */
export const ETIQUETA_DOCUMENTO_FIRMADO = {
  avisoPrivacidad: "Aviso de privacidad firmado",
  consentimientoUsoImagen: "Uso de imagen firmado",
  consentimiento: "Consentimiento informado general firmado",
  acuerdoPago: "Acuerdo de pago firmado",
  contratoServicios: "Contrato de servicios firmado",
  consentimientoOrtodoncia: "Consentimiento de ortodoncia firmado",
  consentimientoCirugiaBucal: "Consentimiento de cirugía bucal firmado",
  consentimientoEndodoncia: "Consentimiento de endodoncia firmado",
  consentimientoOdontopediatria: "Consentimiento de odontopediatría firmado",
  consentimientoProtesisDental: "Consentimiento de prótesis dental firmado",
  consentimientoConclusionOrtodoncia: "Conclusión de ortodoncia firmada",
  consentimientoConformidadProtesis: "Conformidad de prótesis firmada",
  hojaAltaEgreso: "Hoja de alta o egreso firmada",
  // El contrato de ortodoncia se firma desde el expediente (pestaña Consentimientos Informados), no desde Documentos.
  contratoOrtodoncia: "Contrato de ortodoncia firmado",
} as const;

export type ClaveDocumentoFirmado = keyof typeof ETIQUETA_DOCUMENTO_FIRMADO;

export const TIPOS_DOCUMENTO = [
  "Estudio de laboratorio",
  "Receta o indicaciones",
  "Referencia o interconsulta",
  // Genérico, de antes de que cada consentimiento tuviera su tipo: se conserva para las fotos ya subidas.
  "Consentimiento firmado",
  ...Object.values(ETIQUETA_DOCUMENTO_FIRMADO),
  "Resumen médico",
  "Otro",
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

type ConDetalles = { tipo?: string; nota?: string };

/** Para cada papel firmable, la fecha (AAAA-MM-DD) de la foto firmada más reciente. Los que no tienen foto no aparecen. */
export function documentosFirmadosPorClave(documentos: (ConDetalles & { fecha: string })[]): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const [clave, etiqueta] of Object.entries(ETIQUETA_DOCUMENTO_FIRMADO)) {
    const fechas = documentos
      .filter((d) => d.tipo === etiqueta)
      .map((d) => (d.fecha ?? "").slice(0, 10))
      .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f));
    if (fechas.length > 0) resultado[clave] = fechas.sort().at(-1)!;
  }
  return resultado;
}

export function esTipoDocumento(valor: unknown): valor is TipoDocumento {
  return typeof valor === "string" && (TIPOS_DOCUMENTO as readonly string[]).includes(valor);
}

/** Lo que se guarda junto a la foto: solo las llaves que traen algo (Firestore no acepta `undefined`). */
export function detallesDocumentoParaGuardar(detalles: ConDetalles): ConDetalles {
  const resultado: ConDetalles = {};
  if (esTipoDocumento(detalles.tipo)) resultado.tipo = detalles.tipo;
  const nota = limpiarNotaRadiografia(detalles.nota);
  if (nota) resultado.nota = nota;
  return resultado;
}

/** La foto con sus detalles nuevos: reemplaza el tipo y la nota anteriores (si se vacían, se quitan). */
export function conDetallesDocumento<T extends ConDetalles>(foto: T, detalles: ConDetalles): Omit<T, "tipo" | "nota"> & ConDetalles {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { tipo: _tipo, nota: _nota, ...resto } = foto;
  return { ...resto, ...detallesDocumentoParaGuardar(detalles) };
}

/** "Estudio de laboratorio" o, si no se dijo el tipo, "Documento". */
export function etiquetaDocumento(foto: ConDetalles): string {
  return esTipoDocumento(foto.tipo) ? foto.tipo : "Documento";
}

/** "Estudio de laboratorio — biometría hemática" (o solo una de las dos partes); `undefined` si no hay nada que decir. */
export function descripcionDeDocumento(foto: ConDetalles): string | undefined {
  const partes = [esTipoDocumento(foto.tipo) ? foto.tipo : "", limpiarNotaRadiografia(foto.nota)].filter(Boolean);
  return partes.length > 0 ? partes.join(" — ") : undefined;
}

/** Nombre del archivo con el que le llega el documento al colega: "Documento Estudio de laboratorio (2026-10-20).jpg".
 * Sin tipo queda "Documento (2026-10-20).jpg". */
export function nombreCompartidoDeDocumento(foto: ConDetalles & { fecha: string }): string {
  const fecha = (foto.fecha ?? "").slice(0, 10);
  return `Documento${esTipoDocumento(foto.tipo) ? ` ${foto.tipo}` : ""}${fecha ? ` (${fecha})` : ""}.jpg`;
}
