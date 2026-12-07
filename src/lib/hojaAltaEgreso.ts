/** Hoja de alta / egreso del tratamiento (NOM-004-SSA3-2012). Deja constancia de cómo terminó la
 * atención de un paciente: porque se concluyó el tratamiento, porque el propio paciente decidió no
 * continuarlo (egreso voluntario) o porque dejó de acudir y no se le pudo localizar (abandono).
 *
 * Es un documento para imprimir y firmar con pluma, como los consentimientos. Los textos viven aquí,
 * separados del componente, para poder probarlos sin pintar nada. */

import { renderPlantilla } from "./formatosWhatsapp";

export type TipoHojaAlta = "conclusion" | "voluntario" | "abandono";

export const TIPOS_HOJA_ALTA: TipoHojaAlta[] = ["conclusion", "voluntario", "abandono"];

export type ConfigTipoHojaAlta = {
  /** Texto corto para elegir el tipo. */
  etiqueta: string;
  /** Título que sale impreso arriba de la hoja. */
  titulo: string;
  /** Qué se pide capturar y qué se imprime: cambia según el motivo del alta. */
  pideTratamientoPendiente: boolean;
  pideMotivoPaciente: boolean;
  pideIntentosContacto: boolean;
  /** El paciente (o su representante) firma la hoja. En el abandono no hay con quién firmarla. */
  firmaPaciente: boolean;
  /** Etiqueta del cuadro de "lo hecho" según el caso. */
  etiquetaHecho: string;
  /** Plantilla de la declaración. Marcadores: `{{paciente}}`, `{{medico}}`, `{{clinica}}`, `{{firmante}}`. */
  declaracion: string;
};

const declaracionConclusion = `Se hace constar que {{paciente}} concluyó el tratamiento odontológico indicado por {{medico}}{{enClinica}}, en los términos descritos en esta hoja, y que con esta fecha se le da de alta del tratamiento activo.
Se le explicaron las indicaciones de mantenimiento y de revisión periódica descritas arriba, y se le resolvieron sus dudas.
Yo, {{firmante}}, declaro que recibí esa información y que estoy conforme con el cierre de mi tratamiento. Entiendo que puedo acudir a revisión cuando lo necesite y que puedo solicitar un resumen de mi expediente clínico.`;

const declaracionVoluntario = `Yo, {{firmante}}, declaro que por mi propia voluntad decido suspender o no continuar el tratamiento odontológico de {{paciente}} con {{medico}}{{enClinica}}, sin haberlo concluido.
Se me explicó el estado en que queda el tratamiento (lo realizado y lo pendiente, descritos arriba), las alternativas para continuarlo y los riesgos de suspenderlo: entre ellos persistencia o avance de caries, infección y dolor, pérdida de piezas dentales, pérdida o falla de los trabajos ya realizados y que un tratamiento incompleto puede no dar el resultado esperado ni el funcional ni el estético.
Comprendo que el profesional no es responsable de las consecuencias que deriven de que yo suspenda el tratamiento en contra de sus indicaciones. Esto no limita mis derechos como paciente.
Entiendo que puedo reanudar mi atención en cualquier momento, previa valoración, y que puedo solicitar un resumen de mi expediente clínico.`;

const declaracionAbandono = `Se hace constar que {{paciente}} suspendió su tratamiento odontológico con {{medico}}{{enClinica}} sin haberlo concluido: dejó de acudir a sus citas y, a pesar de los intentos de localización descritos arriba, no fue posible contactarlo(a) ni obtener su firma.
El tratamiento queda registrado como suspendido por abandono en el estado descrito arriba (lo realizado y lo pendiente). Se deja constancia para efectos del expediente clínico.
Si el paciente desea reanudar su atención, podrá acudir en cualquier momento para una nueva valoración.`;

export const CONFIG_TIPOS_HOJA_ALTA: Record<TipoHojaAlta, ConfigTipoHojaAlta> = {
  conclusion: {
    etiqueta: "Alta por conclusión del tratamiento",
    titulo: "Hoja de Alta del Tratamiento",
    pideTratamientoPendiente: false,
    pideMotivoPaciente: false,
    pideIntentosContacto: false,
    firmaPaciente: true,
    etiquetaHecho: "Tratamiento realizado",
    declaracion: declaracionConclusion,
  },
  voluntario: {
    etiqueta: "Egreso voluntario (el paciente decide no continuar)",
    titulo: "Hoja de Egreso Voluntario",
    pideTratamientoPendiente: true,
    pideMotivoPaciente: true,
    pideIntentosContacto: false,
    firmaPaciente: true,
    etiquetaHecho: "Tratamiento realizado hasta hoy",
    declaracion: declaracionVoluntario,
  },
  abandono: {
    etiqueta: "Abandono del tratamiento (no se pudo localizar al paciente)",
    titulo: "Constancia de Suspensión del Tratamiento por Abandono",
    pideTratamientoPendiente: true,
    pideMotivoPaciente: false,
    pideIntentosContacto: true,
    firmaPaciente: false,
    etiquetaHecho: "Tratamiento realizado hasta la última cita",
    declaracion: declaracionAbandono,
  },
};

export type DatosDeclaracionHojaAlta = {
  paciente: string;
  medico?: string;
  clinica?: string;
  /** Quien firma por el paciente: él mismo, o su madre, padre o tutor si es menor. */
  firmante?: string;
};

/** La declaración lista para imprimir. Si falta un dato se usa una frase neutra, sin dejar huecos. */
export function declaracionHojaAlta(tipo: TipoHojaAlta, datos: DatosDeclaracionHojaAlta): string {
  const clinica = datos.clinica?.trim();
  return renderPlantilla(CONFIG_TIPOS_HOJA_ALTA[tipo].declaracion, {
    paciente: datos.paciente.trim() || "el paciente",
    medico: datos.medico?.trim() || "el profesional que lo atiende",
    enClinica: clinica ? ` en ${clinica}` : "",
    firmante: datos.firmante?.trim() || datos.paciente.trim() || "el paciente",
  });
}
