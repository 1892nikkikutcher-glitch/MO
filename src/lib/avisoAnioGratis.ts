/** Correo que se manda a los consultorios que ya existían cuando se encendió la campaña "Año gratis".
 * Solo arma el texto (sin red ni base de datos) para poder probarlo y mostrarlo antes de enviar. */

export type CorreoAnioGratis = { asunto: string; texto: string; html: string };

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
    "Además, si invitas a un colega y registra su primer paciente, los dos ganan 30 días más. Tu liga para invitar está en el botón «Compartir MO».",
    "Y si quieres que te dejemos todo listo (importar tus pacientes, revisar tu agenda y enseñarte lo básico en 15 minutos, sin costo), pídelo desde MO en «Instalación asistida».",
  ];
  const texto = [saludo, ...parrafos, `Entrar a MO: ${args.enlace}`, "Equipo de MO"].join("\n\n");
  const html =
    `<p>${escaparHtml(saludo)}</p>` +
    parrafos.map((p) => `<p>${escaparHtml(p)}</p>`).join("") +
    `<p><a href="${escaparHtml(args.enlace)}">Entrar a MO</a></p><p>Equipo de MO</p>`;
  return { asunto: `Tu año gratis en MO te está esperando`, texto, html };
}
