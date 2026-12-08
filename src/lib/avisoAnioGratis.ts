/** Correo que se manda a los consultorios que ya existían cuando se encendió la campaña "Año gratis".
 * Solo arma el texto (sin red ni base de datos) para poder probarlo y mostrarlo antes de enviar. */

import { aplicaBeneficioDeLanzamiento } from "./anioGratis";
import { REFERIDOS } from "./planesConfig";
import { tieneCortesia, type ClinicInfo, type SuscripcionPlan } from "./patientData";

export type CorreoAnioGratis = { asunto: string; texto: string; html: string };

/** ¿Tiene sentido avisarle del año gratis? Solo a un consultorio que todavía puede reclamarlo: en prueba (nadie que
 * ya paga), sin cortesía, con la cuenta activa y sin año ya reclamado. Una cuenta de clínica (plan Clínicas) no. */
export function puedeRecibirAvisoAnioGratis(
  clinica: Pick<ClinicInfo, "anioGratisHasta" | "cortesia" | "estadoCuenta" | "tipoCuenta">,
  suscripcion: Partial<Pick<SuscripcionPlan, "planActivo" | "estadoSuscripcion">>
): boolean {
  if (clinica.anioGratisHasta || tieneCortesia(clinica)) return false;
  if (clinica.estadoCuenta && clinica.estadoCuenta !== "activa") return false;
  if (!aplicaBeneficioDeLanzamiento(clinica)) return false;
  if ((suscripcion.planActivo ?? "prueba") !== "prueba") return false;
  return (suscripcion.estadoSuscripcion ?? "prueba") !== "activa";
}

/** Número de WhatsApp de México a 10 dígitos, o "" si no es válido. Acepta espacios, guiones, paréntesis, "+52" o "52"
 * adelante. Es lo que se guarda y lo que luego arma el enlace de WhatsApp. */
export function normalizarWhatsappMx(valor: unknown): string {
  if (typeof valor !== "string") return "";
  let digitos = valor.replace(/\D/g, "");
  if (digitos.length === 12 && digitos.startsWith("52")) digitos = digitos.slice(2);
  if (digitos.length === 13 && digitos.startsWith("521")) digitos = digitos.slice(3);
  return /^[1-9]\d{9}$/.test(digitos) ? digitos : "";
}

function escaparHtml(texto: string) {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function armarCorreoAnioGratis(args: {
  /** Nombre del consultorio (o de la persona); si viene vacío se saluda sin nombre. */
  nombre: string;
  dias: number;
  /** Lugares que quedan del cupo; si es 0 no se presume escasez. */
  restantes: number;
  enlace: string;
}): CorreoAnioGratis {
  const saludo = args.nombre.trim() ? `Hola, ${args.nombre.trim()}:` : "Hola:";
  const escasez = args.restantes > 0 ? ` Solo hay lugar para los primeros consultorios (quedan ${args.restantes}).` : "";
  const parrafos = [
    `Queremos agradecerte por usar MO desde antes. Por eso, tu consultorio puede usar MO ${args.dias} días sin pagar la suscripción.${escasez}`,
    "No tienes que pedirlo ni llenar nada: solo entra a MO con tu correo de siempre y tu año gratis se activa solo. Dentro verás cuántos días te quedan.",
    `Además, si invitas a un colega y registra su primer paciente, los dos ganan ${REFERIDOS.diasParaQuienInvita} días más. Tu liga para invitar está en el botón «Compartir MO».`,
    "Y si quieres que te dejemos todo listo (importar tus pacientes, revisar tu agenda y enseñarte lo básico en 15 minutos, sin costo), pídelo desde MO en «Instalación asistida».",
  ];
  const texto = [saludo, ...parrafos, `Entrar a MO: ${args.enlace}`, "Equipo de MO"].join("\n\n");
  const html =
    `<p>${escaparHtml(saludo)}</p>` +
    parrafos.map((p) => `<p>${escaparHtml(p)}</p>`).join("") +
    `<p><a href="${escaparHtml(args.enlace)}">Entrar a MO</a></p><p>Equipo de MO</p>`;
  return { asunto: `Tu año gratis en MO te está esperando`, texto, html };
}
